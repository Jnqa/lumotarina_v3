const jwt = require('jsonwebtoken');
const { isAdmin } = require('./masterRole');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('JWT_SECRET must be configured');

const validKey = key => typeof key === 'string' && key.length > 0 && key.length <= 128 &&
  !/[./#$\[\]\\\x00-\x20\x7f]/.test(key) && !['__proto__', 'prototype', 'constructor'].includes(key);

function sessionActor(payload) {
  const value = payload?.tgId;
  if (!['string', 'number'].includes(typeof value) || !validKey(String(value))) return null;
  return value;
}

function readSession(req) {
  const token = req.cookies?.session;
  if (!token) return null;
  const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  // Existing signed sessions did not contain a type; accept them until they expire.
  // A magic-link token has tg_id, not tgId, and is never a session credential.
  if (!payload || !Number.isFinite(payload.exp) || payload.tg_id !== undefined ||
      (payload.type !== undefined && payload.type !== 'session') || sessionActor(payload) === null) {
    throw new Error('Invalid session');
  }
  return payload;
}

function requireAuth(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    req.user = readSession(req);
    if (!req.user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Invalid or expired session' });
  }
}

function canAccessUserData(req, targetUserId) {
  const actor = sessionActor(req.user);
  return actor !== null && (String(actor) === String(targetUserId) || isAdmin(actor));
}

function requireOwner(param) {
  return (req, res, next) => {
    const id = req.params[param];
    if (!validKey(id) || (req.params.noteId !== undefined && !validKey(req.params.noteId))) {
      return res.status(400).json({ error: 'Invalid identifier' });
    }
    if (!canAccessUserData(req, id)) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}

module.exports = { requireAuth, canAccessUserData, requireOwner, validKey, readSession };
