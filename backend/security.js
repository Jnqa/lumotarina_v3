const { createHash, timingSafeEqual } = require('node:crypto');

const publicFields = ['displayName', 'color', 'profilePicture'];
const profileFields = [...publicFields, 'firstName', 'lastName', 'sex', 'username', 'achievements',
  'lucoins', 'role', 'stats', 'subscriptions', 'subscribers', 'createdAt', 'tg_id', 'telegramId'];
const editableFields = [...publicFields, 'firstName', 'lastName', 'sex'];

function pick(record, keys) {
  if (!record || typeof record !== 'object') return {};
  return Object.fromEntries(keys.filter(key => Object.hasOwn(record, key)).map(key => [key, record[key]]));
}

function stringFields(record, keys) {
  return Object.fromEntries(Object.entries(pick(record, keys)).filter(([, value]) => typeof value === 'string'));
}
function publicProfile(record) { return stringFields(record, publicFields); }
function privateProfile(record) { return pick(record, profileFields); }
function adminProfile(id, record) { return { ...stringFields(record, [...publicFields, 'username']), tg_id: id }; }

function profilePatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (!keys.length || keys.some(key => !editableFields.includes(key) ||
      typeof body[key] !== 'string' || body[key].length > 2048)) return null;
  return pick(body, editableFields);
}

function notePatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const editable = ['type', 'title', 'name', 'description', 'tags', 'gender', 'placeId'];
  // The current editor sends server-managed metadata back when editing an existing note.
  const accepted = [...editable, 'id', 'createdAt', 'updatedAt'];
  if (Object.keys(body).some(key => !accepted.includes(key))) return null;
  const out = pick(body, editable);
  if (!Object.keys(out).length) return null;
  for (const [key, value] of Object.entries(out)) {
    if (key === 'tags') {
      if (!Array.isArray(value) || value.length > 100 ||
          value.some(tag => typeof tag !== 'string' || tag.length > 256)) return null;
    } else if (typeof value !== 'string' || value.length > 64000) return null;
  }
  return out;
}

function matchesAdminPassword(input) {
  const password = process.env.ADMIN_PANEL_PASSWORD;
  if (typeof input !== 'string' || !password || input.length > 4096) return false;
  const digest = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(input), digest(password));
}

// Bounded in-memory fixed-window limiter. The default Express IP is the direct
// peer (often nginx); the global ceiling also covers clients using many IPs.
function rateLimit({ limit, windowMs, globalLimit = limit * 10 }) {
  let start = Date.now(), total = 0;
  const clients = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (now - start >= windowMs) { start = now; total = 0; clients.clear(); }
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const count = clients.get(key) || 0;
    res.set('Cache-Control', 'no-store');
    if (total >= globalLimit || count >= limit) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((start + windowMs - now) / 1000))));
      return res.status(429).json({ success: false, error: 'Too many requests' });
    }
    total++;
    clients.set(key, count + 1);
    next();
  };
}

function requireAdminPassword(req, res, next) {
  res.set('Cache-Control', 'no-store');
  // No credential is accepted in req.query.
  if (!matchesAdminPassword(req.body?.password ?? req.body?.adminPassword)) {
    return res.status(401).json({ success: false, error: 'Invalid admin password' });
  }
  next();
}

module.exports = { publicProfile, privateProfile, adminProfile, profilePatch, notePatch,
  rateLimit, requireAdminPassword };
