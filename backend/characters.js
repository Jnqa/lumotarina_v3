const express = require('express');
const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');
const router = express.Router();
const { randomUUID } = require('node:crypto');

// Records predating versioning acquire a unique revision on their first write.
const revisionOf = (record, owner, key) => record._revision ?? JSON.stringify([String(owner), String(key)]);
const { requireAuth, validKey } = require('./auth');
const { isMaster, isAdmin } = require('./masterRole');


function authorizeWrite(req, res, next) {
  const { id, charId } = req.params;
  if (!validKey(id) || (charId !== undefined && !validKey(charId))) {
    return res.status(400).json({ error: 'Invalid identifier' });
  }
  const actor = req.user?.tgId;
  if (!['number', 'string'].includes(typeof actor) || !validKey(String(actor))) {
    return res.status(401).json({ error: 'Invalid session' });
  }
  const uid = String(actor);
  const masterEdit = req.method === 'PUT' && isMaster(uid);
  if (uid !== id && !masterEdit && !isAdmin(uid)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (req.method !== 'DELETE' && (!req.body || typeof req.body !== 'object' ||
      Array.isArray(req.body) || !Object.keys(req.body).length)) {
    return res.status(400).json({ error: 'Expected an object' });
  }
  next();
}

function authorizeRead(req, res, next) {
  const { id, charId } = req.params;
  if ((id !== undefined && !validKey(id)) || (charId !== undefined && !validKey(charId))) {
    return res.status(400).json({ error: 'Invalid identifier' });
  }
  const actor = req.user?.tgId;
  if (!['number', 'string'].includes(typeof actor) || !validKey(String(actor))) {
    return res.status(401).json({ error: 'Invalid session' });
  }
  if (id !== String(actor) && !isMaster(actor) && !isAdmin(actor)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  res.set('Cache-Control', 'no-store');
  next();
}

function readSheet(req, res, next) {
  // The rewind view uses this public projection for speaker labels and portraits.
  const fields = typeof req.query.fields === 'string' ? req.query.fields.split(',').map(field => field.trim()).filter(Boolean) : [];
  if (fields.length && fields.every(field => field === 'name' || field === 'picture')) {
    if (!validKey(req.params.id) || !validKey(req.params.charId)) return res.status(400).json({ error: 'Invalid identifier' });
    req.publicProjection = true;
    return next();
  }
  requireAuth(req, res, () => authorizeRead(req, res, next));
}

const teaData = require('./characters/tea_master.json');

// ensure JSON bodies are parsed for these routes
router.use(express.json());

// Получить список классов из JSON
router.get('/classes', (req, res) => {
  const filePath = path.join(__dirname, 'characters', 'classes.json');
  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.status(500).json({ error: 'Cannot read classes.json' });

    try {
      const json = JSON.parse(data);
      // Убираем .json из каждого класса
      const classes = (json.classes || []).map(name => name.replace(/\.json$/, ''));
      res.json(classes);
    } catch (e) {
      res.status(500).json({ error: 'Invalid JSON' });
    }
  });
});

router.get('/class/:name', (req, res) => {
  const className = req.params.name;
  const filePath = path.join(__dirname, 'characters', 'classes', `${className}.json`);

  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) {
      console.error(`Cannot read file for class ${className}:`, err);
      return res.status(404).json({ error: `Class ${className} not found` });
    }

    try {
      const json = JSON.parse(data);
      res.json(json);
    } catch (e) {
      console.error(`Invalid JSON in ${className}.json:`, e);
      res.status(500).json({ error: 'Invalid JSON' });
    }
  });
});

// Получить список abilities из JSON
router.get('/abilities', (req, res) => {
  const filePath = path.join(__dirname, 'characters', 'abilities.json');
  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.status(500).json({ error: 'Cannot read abilities.json' });

    try {
      const json = JSON.parse(data);
      res.json(json);
    } catch (e) {
      res.status(500).json({ error: 'Invalid JSON' });
    }
  });
});

// Получить список tea из JSON
router.get('/tea', (req, res) => {
  res.json(teaData);
});

router.get('/tea/:type/:id', (req, res) => {
  const { type, id } = req.params;

  const table = teaData.tables.find(t => t.id === type);
  if (!table) {
    return res.status(404).json({ error: 'Table not found /characters/tea/tea_effects/ or  /characters/tea/mind_cleanse/' });
  }

let roll;

  // random или 0 → случайный бросок
  if (id === 'random' || Number(id) === 0) {
    roll = Math.floor(Math.random() * table.effects.length) + 1;
  } else {
    roll = Number(id);
  }

  if (isNaN(roll)) {
    return res.status(400).json({ error: 'Invalid id. Use number 1-20 or 0 / "random"' });
  }

  const effect = table.effects.find(e => e.roll === roll);
  if (!effect) {
    return res.status(404).json({ error: 'Effect not found (1-20) ?' });
  }

  res.json({
    roll,
    ...effect
  });
});

// Получить типы умений из JSON
router.get('/action_types', (req, res) => {
  const filePath = path.join(__dirname, 'characters', 'classes.json');
  fs.readFile(filePath, 'utf8', (err, data) => {
    if (err) return res.status(500).json({ error: 'Cannot read classes.json' });

    try {
      const json = JSON.parse(data);
      // Убираем .json из каждого класса
      const action_types = (json.action_types);
      res.json(action_types);
    } catch (e) {
      res.status(500).json({ error: 'Invalid JSON' });
    }
  });
});


// Получить персонажей пользователя
router.get('/user/:id', requireAuth, authorizeRead, async (req, res) => {
  const tg_id = req.params.id;
  try {
    const charsRef = admin.database().ref(`characters/${tg_id}`);
    const snapshot = await charsRef.once('value');
    const records = snapshot.val() || [];
    for (const [key, record] of Object.entries(records)) {
      if (record && typeof record === 'object') record._revision = revisionOf(record, tg_id, key);
    }
    res.json(records);
  } catch (e) {
    console.error('GET /characters/user/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Получить одного персонажа
router.get('/user/:id/:charId', readSheet, async (req, res) => {
  const tg_id = req.params.id;
  const charId = req.params.charId;
  const fields = req.query.fields;
  try {
    const charRef = admin.database().ref(`characters/${tg_id}/${charId}`);
    const snap = await charRef.once('value');
    const data = snap.val();
    if (!data) return res.status(404).json({ error: 'Not found' });
    // Add the id field since it's stored as the key in Firebase
    const hpMax = data?.hpMax || 0;
    const con = data?.abilities?.Constitution || 0;
    const TotalMaxHP = hpMax + con;
    const result = { ...data, _revision: revisionOf(data, tg_id, charId), id: charId, totalMaxHP: TotalMaxHP };
    // If fields query specified, return only requested fields
    if (fields) {
      const requested = String(fields).split(',').map(f => f.trim()).filter(Boolean);
      const out = {};
      if (req.publicProjection) {
        if (requested.includes('name')) out.name = typeof data.name === 'string' ? data.name : typeof data.title === 'string' ? data.title : null;
        if (requested.includes('picture') && typeof data.picture === 'string') out.picture = data.picture;
        return res.json(out);
      }
      requested.forEach(f => {
        if (f === '_revision') out._revision = revisionOf(data, tg_id, charId);
        else if (f === 'name') {
          out.name = data.name || data.title || null;
        } else if (f === 'id' || f === 'charId') {
          out[f] = charId;
        } else if (Object.hasOwn(data, f) && !['__proto__', 'constructor', 'prototype'].includes(f)) {
          out[f] = data[f];
        }
      });
      return res.json(out);
    }

    res.json(result);
  } catch (e) {
    console.error('GET /characters/user/:id/:charId error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Получить MaxHP
router.get('/maxhp/:id/:charId', requireAuth, authorizeRead, async (req, res) => {
  const tg_id = req.params.id;
  const charId = req.params.charId;
  try {
    const charRef = admin.database().ref(`characters/${tg_id}/${charId}`);
    const snap = await charRef.once('value');
    const data = snap.val();
    if (!data) return res.status(404).json({ error: 'Not found' });
    const result = { ...data, id: charId };
    const base = result?.hpMax || 0;
    const con = result?.abilities?.Constitution || 0;
    res.json({"hpMax": base, "Constitution": con, "TotalMaxHP": base + con});
  } catch (e) {
    console.error('GET /characters/user/:id/:charId error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Получить список всех персонажей во всей БД (ownerId, charId, name, picture)
// WARNING: may return large payload on big DBs; used by master-room for selecting players
router.get('/list', requireAuth, authorizeRead, async (req, res) => {
  try {
    // Read users once to map ownerId -> displayName
    const usersRef = admin.database().ref('users');
    const usersSnap = await usersRef.once('value');
    const users = usersSnap.val() || {};

    const rootRef = admin.database().ref('characters');
    const snap = await rootRef.once('value');
    const out = [];
    const defaultPic = 'profile_picture_00.jpg';
    snap.forEach(userSnap => {
      const userId = userSnap.key;
      const chars = userSnap.val();
      if (!chars) return;
      const ownerDisplayName = (users[userId] && users[userId].displayName) ? users[userId].displayName : 'Игрок';
      Object.keys(chars).forEach(charId => {
        const ch = chars[charId];
        if (!ch) return;
        out.push({
          ownerId: userId,
          _revision: revisionOf(ch, userId, charId),
          ownerDisplayName,
          charId: charId,
          name: ch.name || ch.title || `char_${charId}`,
          picture: ch.picture || defaultPic,
        });
      });
    });
    res.json(out);
  } catch (e) {
    console.error('GET /characters/list error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Создать нового персонажа
router.post('/user/:id', requireAuth, authorizeWrite, async (req, res) => {
  const tg_id = req.params.id;
  const character = req.body;
  try {
    const charsRef = admin.database().ref(`characters/${tg_id}`);
    // Get all existing character keys and find the max numeric id
    const snapshot = await charsRef.once('value');
    const existing = snapshot.val() || {};
    let maxId = 0;
    Object.keys(existing).forEach(key => {
      const num = parseInt(key, 10);
      if (!isNaN(num) && num > maxId) maxId = num;
    });
    const _revision = randomUUID();
    // A competing request may have claimed the same key since the snapshot.
    for (let offset = 1; offset <= 16; offset++) {
      const id = maxId + offset;
      if (!Number.isSafeInteger(id)) break;
      const result = await charsRef.child(String(id)).transaction(current =>
        current === null ? { ...character, id, _revision } : undefined
      );
      if (result.committed) return res.json({ success: true, id: String(id), _revision });
    }
    return res.status(409).json({ error: 'Could not allocate a character ID' });
  } catch (e) {
    console.error('POST /characters/user/:id error', e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Every writer compares the revision inside the same RTDB transaction.
function writeCharacter(change) {
  return async (req, res) => {
    const expected = req.body?._revision;
    if (typeof expected !== 'string' || !expected) {
      return res.status(428).json({ error: 'Reload character before saving' });
    }
    const { id, charId } = req.params;
    const revision = randomUUID();
    try {
      const ref = admin.database().ref(`characters/${id}/${charId}`);
      let removed = false;
      const result = await ref.transaction(current => {
        // A cold SDK cache can initially supply null. Propose null so Firebase
        // checks the server and retries with its actual value when necessary.
        removed = current !== null && change === removeCharacter;
        if (current === null) return null;
        if (revisionOf(current, id, charId) !== expected) return undefined;
        const next = change(current, req);
        if (next == null) return next; // undefined aborts, null deletes
        return { ...next, _revision: revision };
      });
      if (!result.committed) return res.status(409).json({ error: 'Update conflict' });
      if (!result.snapshot.exists()) {
        if (change === removeCharacter && removed) return res.json({ success: true });
        return res.status(404).json({ error: 'Not found' });
      }
      res.json({ success: true, _revision: revision });
    } catch (error) {
      console.error('Character transaction failed', error.code);
      res.status(500).json({ error: 'Server error' });
    }
  };
}

function removeCharacter() { return null; }

const guards = [requireAuth, authorizeWrite];
const pathToCharacter = '/user/:id/:charId';

router.put(pathToCharacter, ...guards, (req, res, next) => {
  if (Object.keys(req.body).some(key => key.includes('/'))) {
    return res.status(400).json({ error: 'Expected top-level fields' });
  }
  next();
}, writeCharacter((current, req) => {
  const patch = { ...req.body };
  for (const key of ['id', '_revision', 'totalMaxHP']) delete patch[key];
  return { ...current, ...patch };
}));

router.delete(pathToCharacter, ...guards, writeCharacter(removeCharacter));

const items = ['/inventory', '/items'].map(suffix => pathToCharacter + suffix);
router.post(items, ...guards, (req, res, next) => {
  if (!req.body.item) return res.status(400).json({ error: 'Item is required' });
  next();
}, writeCharacter((current, req) => ({
  ...current, inventory: [...(Array.isArray(current.inventory) ? current.inventory : []), req.body.item]
})));

router.delete(items.map(url => url + '/:index'), ...guards, (req, res, next) => {
  const { index } = req.params;
  if (!/^\d+$/.test(index) || !Number.isSafeInteger(Number(index))) {
    return res.status(400).json({ error: 'Invalid index' });
  }
  next();
}, writeCharacter((current, req) => {
  const inventory = Array.isArray(current.inventory) ? [...current.inventory] : [];
  const index = Number(req.params.index);
  if (index >= inventory.length) return undefined;
  inventory.splice(index, 1);
  return { ...current, inventory };
}));

router.get(pathToCharacter + '/items', requireAuth, authorizeRead, async (req, res) => {
  try {
    const { id, charId } = req.params;
    const snapshot = await admin.database().ref(`characters/${id}/${charId}/inventory`).once('value');
    res.json(Array.isArray(snapshot.val()) ? snapshot.val() : []);
  } catch {
    res.status(500).json({ error: 'Server error' });
  }
});

for (const [field, fallback] of [['note', ''], ['picture', 'profile_picture_00.jpg']]) {
  const route = pathToCharacter + '/' + field;
  router.get(route, requireAuth, authorizeRead, async (req, res) => {
    try {
      const { id, charId } = req.params;
      const snapshot = await admin.database().ref(`characters/${id}/${charId}`).once('value');
      const record = snapshot.val();
      if (!record) return res.status(404).json({ error: 'Not found' });
      res.json({ [field]: record[field] || fallback, _revision: revisionOf(record, id, charId) });
    } catch {
      res.status(500).json({ error: 'Server error' });
    }
  });
  router.post(route, ...guards, (req, res, next) => {
    if (typeof req.body[field] !== 'string') return res.status(400).json({ error: 'Expected text' });
    next();
  }, writeCharacter((current, req) => ({ ...current, [field]: req.body[field] })));
}

module.exports = router;
