# Security update — rollout notes

This patch is intentionally staged before production deployment.

## Build and runtime
- Backend and frontend builder use supported Node.js 24 LTS; backend runs as the non-root node user, with a read-only filesystem, dropped capabilities and temporary /tmp.
- Both build contexts exclude .env files and credential file types. The backend image must contain no .env. Do not use the old untracked gotopi.sh; it copied ignored files, including backend/.env.
- Production receives all credentials via /secrets/lumotarina/.env only; the obsolete mount pointing at a directory named firebase_sa.json is removed. Backend uses the Firebase credentials supplied through environment variables.
- Proxy logs URI paths without query strings or Referer headers. HTTPS makes use of conservative security headers; frontend Telegram embedding is retained.

## Before deployment
1. Review changes and tests. Do not commit or send real credentials. Copy only version-controlled changed source plus explicitly reviewed new files to /lumotarina (no .git, .env*, runtime config, certificates, or player data).
2. While the legacy backend container is still running, run python3 tools/security/migrate-runtime-env.py on Raspberry Pi. It reads the currently effective values in memory, appends missing values only, checks exact round-trip through Compose's parser and prints names only. If it reports a mismatch, stop.
3. After approval, repeat with --apply. It saves a mode-0600 backup, secures the parent directory (0700), and atomically replaces host env. Check that the legacy source backend/.env on the Pi is restricted to 0600; move it to secured storage after deployment verification, not into another build context.
4. Build backend/frontend without touching the running containers; stop if a build fails. Verify the image lacks .env/keys, backend runs non-root, and the Compose configuration is valid without printing environment values.
5. Tag the old local images for a short rollback window (do not push old images; they contain embedded secrets). Retain old proxy/config and env backup with restricted access. Recreate only frontend/backend and reload proxy after a config test. Revalidate public endpoints and authorized flows.
6. If checks fail, rollback to the preserved working images/configuration while limiting exposed routes. After success, remove legacy images and old source copies only with owner approval; rotate credentials separately (Telegram, Firebase, S3, JWT/admin), since rotation can invalidate sessions and affect other applications.

Dependency advisory remediation is reviewed separately from the access-control hotfix: avoid indiscriminate npm audit fix --force. Verify production and dev lockfiles and runtime reachability.
