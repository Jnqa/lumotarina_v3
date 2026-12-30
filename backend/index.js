
if (require.main === module) require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const admin = require('firebase-admin');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { requireAuth, requireOwner, validKey } = require('./auth');
const { publicProfile, adminProfile, notePatch, rateLimit, requireAdminPassword } = require('./security');
const { randomUUID } = require('node:crypto');
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET must be configured');
}

const app = express();
app.disable('x-powered-by');
app.use(express.json());
app.use(cookieParser());

// firebase helpers
const fb = require('./firebase');

// Подключение profile.js, characters.js и classes.js
const profileRouter = require('./profile');
const charactersRouter = require('./characters');
const classesRouter = require('./classes');
const storyRouter = require('./routes/characterStory');
const s3LoreRouter = require('./routes/s3Lore');
const loreEditorRouter = require('./routes/loreEditor');
const rewindEditorRouter = require('./routes/rewindEditor');
const { createAtlasRouter } = require('./routes/atlas');
const { isMaster, isAdmin } = require('./masterRole');

// CORS setup (must be before routes)
const allowedOrigins = process.env.CORS_ORIGIN 
  ? process.env.CORS_ORIGIN.split(',').map(s => s.trim()) 
  : ['https://dnd.lumotarina.ru', 'http://localhost:5173', 'http://localhost:5174'];

const isDev = process.env.NODE_ENV !== 'production';

app.use(cors({
  origin: function(origin, callback) {
    // In development, allow all localhost origins
    if (isDev && origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    // allow requests with no origin (like curl, mobile apps)
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','X-Requested-With','Accept']
}));

// Reject browser requests from unrelated origins; cookies alone are not CSRF protection.
app.use((req, res, next) => {
  const origin = req.get('Origin');
  if (origin && !allowedOrigins.includes(origin) && !(isDev && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  next();
});
const loginLimit = rateLimit({ limit: 30, globalLimit: 100, windowMs: 5 * 60000 });
const adminLimit = rateLimit({ limit: 30, globalLimit: 60, windowMs: 5 * 60000 });
app.use('/admin', adminLimit);

// ============ ROUTERS ============

app.use('/profile', profileRouter);
app.use('/characters', charactersRouter);
app.use('/classes', classesRouter);
app.use('/story', storyRouter);
app.use('/get-lore', s3LoreRouter);
app.use('/lore-editor', loreEditorRouter);
app.use('/rewind-editor', rewindEditorRouter);
app.use('/atlas', createAtlasRouter({
  maps: () => admin.database().ref('loreAtlas/maps'),
  readWikiCatalog: s3LoreRouter.readWikiCatalog,
}));

// Endpoint: получить публичные данные пользователя по tg_id
app.get('/auth/user/:id', async (req, res) => {
  const tg_id = req.params.id;
  if (!validKey(tg_id)) return res.status(400).json({ error: 'Invalid identifier' });
  try {
    const userRef = admin.database().ref(`users/${tg_id}`);
    const snapshot = await userRef.once('value');
    const user = snapshot.val();
    if (!user) {
      return res.json({
        displayName: 'Новый пользователь',
        color: '#888',
        profilePicture: '/profile_picture.jpg'
      });
    }
    res.json(publicProfile(user));
  } catch (e) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Endpoint для входа по одноразовой ссылке (JWT)
app.post('/auth/token', loginLimit, async (req, res) => {
  const token = req.body?.token;
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    const id = payload?.tg_id;
    if (payload?.type !== 'magic_link' || !['string', 'number'].includes(typeof id) ||
        !validKey(String(id)) || !Number.isFinite(payload.exp) ||
        typeof payload.jti !== 'string' || !/^[a-f0-9-]{36}$/.test(payload.jti)) {
      return res.status(401).json({ success: false, error: 'Invalid or expired token' });
    }
    // Store only the JTI and expiry, not the token. A transaction blocks replay across restarts.
    const user = await admin.database().ref(`users/${id}`).once('value');
    if (!user.exists()) return res.status(401).json({ success: false, error: 'Invalid or expired token' });
    const use = await admin.database().ref(`magicLinkUses/${payload.jti}`).transaction(current =>
      current === null ? { expiresAt: payload.exp * 1000 } : undefined);
    if (!use.committed) return res.status(401).json({ success: false, error: 'Invalid or expired token' });
    const sessionToken = jwt.sign({ tgId: id, type: 'session' }, JWT_SECRET, { expiresIn: '30d', algorithm: 'HS256' });
    res.cookie('session', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: '/'
    });
    res.json({ success: true, user: { tgId: id } });
  } catch {
    res.status(401).json({ success: false, error: 'Invalid or expired token' });
  }
});

// Endpoint: проверить текущую сессию
app.get('/auth/me', requireAuth, (req, res) => {
  const id = req.user?.tgId;
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, user: req.user, isMaster: isMaster(id), isAdmin: isAdmin(id) });
});

// Endpoint: узнать, есть ли у текущего пользователя пароль (не возвращаем hash)
app.get('/auth/has-password', requireAuth, async (req, res) => {
  try {
    const tgId = req.user.tgId;
    const userRef = admin.database().ref(`users/${tgId}`);
    const snapshot = await userRef.once('value');
    const user = snapshot.val() || {};
    res.json({ success: true, hasPassword: !!user.passwordHash });
  } catch (e) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Endpoint: изменить пароль текущего пользователя (без раскрытия хеша)
app.post('/auth/change-password', requireAuth, loginLimit, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword) > 72 ||
      (oldPassword !== undefined && (typeof oldPassword !== 'string' || oldPassword.length > 4096))) {
    return res.status(400).json({ success: false, error: 'Password must contain 8 or more characters and at most 72 bytes' });
  }
  try {
    const tgId = req.user.tgId;
    const userRef = admin.database().ref(`users/${tgId}`);
    const snapshot = await userRef.once('value');
    const user = snapshot.val() || {};

    // If user already has a password, require oldPassword and verify it
    if (user.passwordHash) {
      if (!oldPassword) return res.status(400).json({ success: false, error: 'oldPassword required' });
      const ok = await bcrypt.compare(oldPassword, user.passwordHash);
      if (!ok) return res.status(401).json({ success: false, error: 'Invalid old password' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await admin.database().ref(`users/${tgId}`).update({ passwordHash: newHash });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Endpoint: выход (logout)
app.post('/auth/logout', (req, res) => {
  res.clearCookie('session', { path: '/' });
  res.json({ success: true });
});

// Endpoint: вход по username и password (требует хеша пароля в БД)
app.post('/auth/login-password', loginLimit, async (req, res) => {
  const { username, password } = req.body;
  if (typeof username !== 'string' || !username.trim() || username.length > 128 ||
      typeof password !== 'string' || !password || password.length > 4096) {
    return res.status(400).json({ success: false, error: 'Username and password required' });
  }

  try {
    // Ищем пользователя по username
    const usersRef = admin.database().ref('users');
    const snapshot = await usersRef.orderByChild('username').equalTo(username).once('value');
    
    if (!snapshot.exists()) {
      return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }

    const usersData = snapshot.val();
    const tgId = Object.keys(usersData)[0];
    const userData = usersData[tgId];

    // Проверяем пароль
    if (!userData.passwordHash) {
      return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }

    const isValidPassword = await bcrypt.compare(password, userData.passwordHash);
    if (!isValidPassword) {
      return res.status(401).json({ success: false, error: 'Invalid username or password' });
    }

    // Создаём JWT и устанавливаем в httpOnly cookie
    const token = jwt.sign({ tgId, type: 'session' }, JWT_SECRET, { expiresIn: '30d', algorithm: 'HS256' });
    
    res.cookie('session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: '/'
    });

    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Endpoint: проверить пароль админ-панели
app.post('/admin/verify-password', requireAdminPassword, (req, res) => {
  res.json({ success: true });
});

// Generate a scoped, single-use login link for an existing account.
app.post('/admin/generate-magic-link', requireAdminPassword, async (req, res) => {
  const id = req.body?.tg_id;
  if (!['string', 'number'].includes(typeof id) || !validKey(String(id))) {
    return res.status(400).json({ success: false, error: 'Invalid user ID' });
  }
  try {
    const current = await admin.database().ref(`users/${id}`).once('value');
    if (!current.exists()) return res.status(404).json({ success: false, error: 'User not found' });
    const token = jwt.sign({ tg_id: id, type: 'magic_link' }, JWT_SECRET, {
      expiresIn: '1h', jwtid: randomUUID(), algorithm: 'HS256'
    });
    res.json({ success: true, token });
  } catch {
    res.status(500).json({ success: false, error: 'Token generation failed' });
  }
});

// POST only: GET query credentials would be recorded in access logs.
app.post('/admin/users', requireAdminPassword, async (req, res) => {
  try {
    const snapshot = await admin.database().ref('users').once('value');
    const users = Object.entries(snapshot.val() || {}).map(([id, data]) => adminProfile(id, data));
    res.json({ success: true, users });
  } catch { res.status(500).json({ success: false, error: 'Server error' }); }
});
app.get('/admin/users', (_req, res) => res.status(405).json({ error: 'Method not allowed' }));

// Endpoint: create new user
app.post('/admin/create-user', requireAdminPassword, async (req, res) => {
  const user = req.body?.user;
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    return res.status(400).json({ success: false, error: 'User data required' });
  }
  try {
    const tg_id = user.tg_id || user.telegramId;
    if (!['string', 'number'].includes(typeof tg_id) || !validKey(String(tg_id)) ||
        typeof user.displayName !== 'string' || !user.displayName.trim() ||
        ['displayName','firstName','lastName','color','sex','profilePicture','username'].some(key =>
          user[key] !== undefined && (typeof user[key] !== 'string' || user[key].length > 2048))) {
      return res.status(400).json({ success: false, error: 'Missing required fields (tg_id, displayName)' });
    }
    
    // Check if user already exists
    const existingUser = await admin.database().ref(`users/${tg_id}`).once('value');
    if (existingUser.exists()) {
      return res.status(409).json({ success: false, error: 'User with this ID already exists' });
    }

    // Create new user object
    const newUserData = {
      tg_id: tg_id,
      telegramId: tg_id,
      displayName: user.displayName,
      firstName: user.firstName || user.displayName,
      lastName: user.lastName || '',
      color: user.color || '#0f9a8f',
      sex: user.sex || 'Female',
      profilePicture: user.profilePicture || '/profile_pictures/profile_picture_00.jpg',
      username: user.username || tg_id,
      createdAt: new Date().toISOString(),
    };

    await admin.database().ref(`users/${tg_id}`).set(newUserData);
    res.json({ success: true, user: adminProfile(String(tg_id), newUserData) });
  } catch (e) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Endpoint: установить пароль для пользователя (для скрипта и админа)
app.post('/admin/set-password', requireAdminPassword, async (req, res) => {
  const { username, newPassword } = req.body || {};
  if (typeof username !== 'string' || !username.trim() || username.length > 128 ||
      typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword) > 72) {
    return res.status(400).json({ success: false, error: 'Valid username and password (8 characters minimum, 72 bytes maximum) required' });
  }
  try {
    // Ищем пользователя по username
    const usersRef = admin.database().ref('users');
    const snapshot = await usersRef.orderByChild('username').equalTo(username).once('value');
    
    if (!snapshot.exists()) {
      return res.status(404).json({ success: false, error: `User with username "${username}" not found` });
    }

    const usersData = snapshot.val();
    const tgId = Object.keys(usersData)[0];
    const userData = usersData[tgId];

    // Хешируем пароль
    const passwordHash = await bcrypt.hash(newPassword, 10);
    
    // Обновляем в БД
    await admin.database().ref(`users/${tgId}`).update({ passwordHash });
    
    res.json({ 
      success: true, 
      message: `Password set for user "${username}" (tgId: ${tgId})` 
    });
  } catch (e) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

const PORT = process.env.PORT || 3111;
const IP = "0.0.0.0";



app.get('/users', requireAuth, async (req, res) => {
  if (!isMaster(req.user.tgId) && !isAdmin(req.user.tgId)) return res.status(403).json({ error: 'Forbidden' });
  try {
    const usersRef = admin.database().ref('users');
    const snapshot = await usersRef.once('value');
    res.json(Object.fromEntries(Object.entries(snapshot.val() || {}).map(([id, data]) => [id, publicProfile(data)])));
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Notes endpoints
app.get('/notes/:userId', requireAuth, requireOwner('userId'), async (req, res) => {
  const userId = req.params.userId;
  try {
    let notes = await fb.listNotes(userId);
    // optional filtering by type or tag
    const { type, tag } = req.query;
    if (type) notes = notes.filter(n => n.type === type);
    if (tag) notes = notes.filter(n => (n.tags || []).includes(tag));
    res.json(notes);
  } catch (e) { res.status(500).json({ error: 'Server error' }); }
});

app.get('/notes/:userId/:noteId', requireAuth, requireOwner('userId'), async (req, res) => {
  const { userId, noteId } = req.params;
  try {
    const note = await fb.getNote(userId, noteId);
    if (!note) return res.status(404).json({ error: 'Not found' });
    res.json(note);
  } catch (e) { res.status(500).json({ error: 'Server error' }); }
});

app.post('/notes/:userId', requireAuth, requireOwner('userId'), async (req, res) => {
  const userId = req.params.userId; const body = notePatch(req.body);
  if (!body) return res.status(400).json({ error: 'Invalid note fields' });
  try {
    const note = await fb.createNote(userId, body);
    res.status(201).json(note);
  } catch (e) { res.status(500).json({ error: 'Server error' }); }
});

app.put('/notes/:userId/:noteId', requireAuth, requireOwner('userId'), async (req, res) => {
  const { userId, noteId } = req.params; const body = notePatch(req.body);
  if (!body) return res.status(400).json({ error: 'Invalid note fields' });
  try {
    const current = await fb.getNote(userId, noteId);
    if (!current) return res.status(404).json({ error: 'Not found' });
    const updated = await fb.updateNote(userId, noteId, body);
    res.json(updated);
  } catch (e) { res.status(500).json({ error: 'Server error' }); }
});

app.delete('/notes/:userId/:noteId', requireAuth, requireOwner('userId'), async (req, res) => {
  const { userId, noteId } = req.params;
  try { await fb.deleteNote(userId, noteId); res.json({ success:true }); } catch (e) { res.status(500).json({ error: 'Server error' }); }
});

// Tag endpoints
app.get('/note_tags/:userId', requireAuth, requireOwner('userId'), async (req, res) => {
  const userId = req.params.userId;
  try { const tags = await fb.listTags(userId); res.json(tags); } catch (e) { res.status(500).json({ error: 'Server error' }); }
});

app.post('/note_tags/:userId', requireAuth, requireOwner('userId'), async (req, res) => {
  const userId = req.params.userId; const name = req.body?.name;
  if (typeof name !== 'string' || !name.trim() || name.length > 256) return res.status(400).json({ error: 'Invalid tag name' });
  try { const t = await fb.createTag(userId, { name }); res.status(201).json(t); } catch (e) { res.status(500).json({ error: 'Server error' }); }
});

// Endpoint: получить displayName пользователя по id (используется в MasterRoom)
app.get('/users/:id/displayName', async (req, res) => {
  const id = req.params.id;
  if (!validKey(id)) return res.status(400).json({ error: 'Invalid identifier' });
  try {
    const nameRef = admin.database().ref(`users/${id}/displayName`);
    const snap = await nameRef.once('value');
    const value = snap.val();
    const displayName = typeof value === 'string' && value ? value : 'Игрок';
    res.json({ displayName });
  } catch (err) {
    console.error('GET /users/:id/displayName error', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Endpoint: проверить, является ли пользователь мастером (MASTERS env)
app.get('/auth/is_master/:id', requireAuth, requireOwner('id'), (req, res) => {
  res.json({ isMaster: isMaster(req.params.id) });
});

// Endpoint: проверить, является ли пользователь админом (ADMINS env)
app.get('/auth/is_admin/:id', requireAuth, requireOwner('id'), (req, res) => {
  res.json({ isAdmin: isAdmin(req.params.id) });
});

// Выводим все маршруты приложения
function listAllRoutes(app) {
  const routes = [];
  app._router.stack.forEach((middleware) => {
    if (middleware.route) {
      const methods = Object.keys(middleware.route.methods)
        .map((m) => m.toUpperCase())
        .join(', ');
      routes.push(`${methods} ${middleware.route.path}`);
    } else if (middleware.name === 'router') {
      middleware.handle.stack.forEach((handler) => {
        if (handler.route) {
          const methods = Object.keys(handler.route.methods)
            .map((m) => m.toUpperCase())
            .join(', ');
          routes.push(`${methods} ${middleware.regexp}${handler.route.path}`);
        }
      });
    }
  });
  return routes;
}

function cleanRoutes(app) {
  const routes = listAllRoutes(app);
  return routes.map(r => {
    // r = "GET /^\\/profile\\/?(?=\\/|$)/i/:id"
    // убираем regex-мусор
    return r.replace(/\/\^\\/, '/')
            .replace(/\\\/\?\(\?=\\\/\|\$\)\/i/g, '')
            .replace(/\/\$/, '');
  });
}

app.get('/help', requireAuth, (req, res) => {
  if (!isAdmin(req.user.tgId)) return res.status(403).json({ error: 'Forbidden' });
  const routes = listAllRoutes(app)
    .map(r => r.replace(/\/\^\\/, '/')
               .replace(/\\\/\?\(\?=\\\/\|\$\)\/i/g, '')
               .replace(/\/\$/, ''));
  res.type('text/plain');      // возвращаем как текст
  res.send(routes.join('\n')); // соединяем переносами
});

// Firebase Admin SDK init
if (require.main === module) admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\n/g, '\n'),
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKeyId: process.env.FIREBASE_PRIVATE_KEY_ID,
  }),
  databaseURL: process.env.FIREBASE_DATABASE_URL,
});

app.get('/', (req, res) => {
  res.send('Backend is running and connected to Firebase!');
});

if (require.main === module) app.listen(PORT, IP, () => {
  console.log(`Server listening on http://${IP}:${PORT}`);
});

module.exports = app;
