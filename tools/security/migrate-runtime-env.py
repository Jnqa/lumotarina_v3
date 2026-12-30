from __future__ import annotations
"""Run only on the Lumotarina host; never print secret values.

Preserve the exact effective configuration of the currently running legacy
container. Compose's actual env-file parser must round-trip every value before
any persistent file is replaced. The default mode is a non-deploying preflight.
"""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from datetime import datetime, timezone

KEY = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
NODE_READ = (
    'const fs=require("fs");const p="/app/.env";'
    'if(!fs.existsSync(p))process.exit(2);'
    'const d=require("dotenv").parse(fs.readFileSync(p));'
    'const effective={};for(const k of Object.keys(d))'
    'effective[k]=Object.prototype.hasOwnProperty.call(process.env,k)?process.env[k]:d[k];'
    'process.stdout.write(JSON.stringify(effective));'
)
REQUIRED = (
    "JWT_SECRET", "ADMIN_PANEL_PASSWORD", "FIREBASE_PROJECT_ID",
    "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY", "FIREBASE_DATABASE_URL",
)

def quiet_json(command, *, stdin=None, cwd=None):
    result = subprocess.run(command, input=stdin, capture_output=True, cwd=cwd,
                            text=True, encoding="utf-8", errors="strict")
    if result.returncode:
        # CLI diagnostics may include configuration values, so never echo them.
        raise RuntimeError("A configuration validation command failed; no secret values displayed.")
    return json.loads(result.stdout)

def compose_env(path: Path) -> dict[str, str]:
    config = {"services": {"audit": {"image": "scratch",
              "env_file": [str(path)], "environment": {"NODE_ENV": "production"}}}}
    value = quiet_json(["docker", "compose", "--env-file", os.devnull,
        "--project-name", "lumotarina-env-check", "-f", "-", "config", "--format", "json"],
        stdin=json.dumps(config), cwd=str(path.parent))
    # config renders literal dollars doubled so its output can be reused as Compose input.
    env = value["services"]["audit"]["environment"]
    return {k: v.replace("$$", "$") if isinstance(v, str) else v for k, v in env.items()}

def serialize(key: str, value: str) -> str:
    if not KEY.fullmatch(key) or "\x00" in value or "\r" in value:
        raise RuntimeError("Unsupported environment entry; automatic migration stopped.")
    # Compose single quotes suppress variable interpolation. Its actual parser is
    # checked below, so any mismatch stops instead of changing a credential.
    return key + "='" + value.replace("'", "\\'") + "'\n"

def private_copy(path: Path, data: bytes):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())

def migrate(args):
    requested = Path(args.host_env)
    if requested.is_symlink():
        raise RuntimeError("Refusing symlink host env file.")
    host = requested.resolve(strict=True)
    if not host.is_file():
        raise RuntimeError("Expected regular host env file.")
    original = host.read_bytes()
    current = compose_env(host)
    old = quiet_json(["docker", "exec", args.container, "node", "-e", NODE_READ])
    # Preserve the existing host file byte-for-byte; append only missing effective
    # values baked into the old image. Do not overwrite deliberate host changes.
    expected = dict(current)
    missing = []
    different = []
    for key, value in old.items():
        if key == "NODE_ENV":
            continue
        if key in current:
            if current[key] != value:
                different.append(key)
        else:
            missing.append(key)
            expected[key] = value
    if different:
        print("Existing host values differ from running settings (names only):", ", ".join(sorted(different)))
        raise RuntimeError("Review configuration mismatch before deployment.")
    if any(not expected.get(key) for key in REQUIRED):
        print("Missing required settings (names only):", ", ".join(k for k in REQUIRED if not expected.get(k)))
        raise RuntimeError("Required runtime settings are incomplete.")
    candidate = original
    if candidate and not candidate.endswith(b"\n"):
        candidate += b"\n"
    candidate += ("\n".join(serialize(k, expected[k]).rstrip("\n") for k in sorted(missing)) + "\n").encode() if missing else b""
    # The temp file is always 0600 and never stored in the repository.
    fd, name = tempfile.mkstemp(prefix=".lumo-env-check-", dir=host.parent)
    tmp = Path(name)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(candidate)
            f.flush()
            os.fsync(f.fileno())
        actual = compose_env(tmp)
        if actual != expected:
            changed = sorted(k for k in set(actual) | set(expected) if actual.get(k) != expected.get(k))
            print("Compose round-trip mismatch (names only):", ", ".join(changed))
            raise RuntimeError("Credential serialization changed values; no file replaced.")
        print("Validation passed; appended setting names:", ", ".join(sorted(missing)) or "(none)")
        print("Effective values matched the legacy container; no values displayed.")
        if args.apply:
            # Refuse if the host file changed since the initial read.
            if host.read_bytes() != original:
                raise RuntimeError("Host env changed during migration; retry safely.")
            host.parent.chmod(0o700)
            host.chmod(0o600)
            stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
            backup = host.parent / (".env.pre-security-" + stamp)
            private_copy(backup, original)
            os.replace(tmp, host)
            host.chmod(0o600)
            print("Host env migrated atomically; protected rollback copy retained.")
        else:
            print("Preflight only; persistent files unchanged.")
    finally:
        tmp.unlink(missing_ok=True)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--host-env", default="/secrets/lumotarina/.env")
    p.add_argument("--container", default="lumotarina-backend-1")
    p.add_argument("--apply", action="store_true")
    a=p.parse_args()
    try:
        migrate(a)
    except Exception as e:
        if isinstance(e, RuntimeError):
            print(str(e))
        else:
            print("Migration stopped:", type(e).__name__, "(details suppressed to protect secrets).")
        raise SystemExit(1)

if __name__=="__main__":
    main()
