const express = require('express');
const admin = require('firebase-admin');
const { S3Client, GetObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
const { requireAuth } = require('../auth');
const { repairMojibake, utf8Buffer } = require('../utils/textEncoding');

const router = express.Router();
const S3_BUCKET = process.env.S3_BUCKET || 'lumotarina-public';
const REWIND_PREFIX = 'rewind';
const S3_BASE_URL = process.env.S3_BASE_URL || 'https://7871309f-1cc3-4e52-b3e7-0092c8fa743f.selstorage.ru';

function parseAllowedEditors() {
  const raw = process.env.EDITOR_USERS || process.env.LORE_EDITOR_USERS || '';
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {}
  return raw.split(',').map(value => value.trim()).filter(Boolean);
}

function requireEditor(req, res, next) {
  if (!parseAllowedEditors().includes(String(req.user.tgId))) {
    return res.status(403).json({ success: false, error: 'Rewind editor access denied' });
  }
  next();
}

function createS3Client() {
  const endpoint = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY;
  const secretAccessKey = process.env.S3_SECRET_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) throw new Error('S3 editor credentials are not configured');
  return new S3Client({
    endpoint: `https://${endpoint}:${process.env.S3_PORT || '443'}`,
    region: process.env.S3_REGION || 'ru-1',
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
  });
}

function validateSegment(value, label) {
  if (!value || value.includes('/') || value.includes('\\') || value === '.' || value === '..') {
    const error = new Error(`Invalid ${label}`);
    error.statusCode = 400;
    throw error;
  }
  return value;
}

function gameKey(fileName) {
  const safeName = validateSegment(fileName, 'file name');
  if (!safeName.endsWith('.md')) throw Object.assign(new Error('Game file must end with .md'), { statusCode: 400 });
  return `${REWIND_PREFIX}/${safeName}`;
}

async function readObject(s3, key) {
  const response = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key }));
  return repairMojibake(await response.Body.transformToString('utf-8'));
}

async function writeObject(s3, key, content, contentType) {
  await s3.send(new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: utf8Buffer(content),
    ContentType: contentType || 'text/plain; charset=utf-8',
  }));
}

function sendError(res, error) {
  const status = error.statusCode || (error.name === 'NoSuchKey' ? 404 : 500);
  res.status(status).json({ success: false, error: status === 500 ? 'Rewind storage error' : error.message });
}

function fileNameFromContent(content) {
  try {
    const path = new URL(content).pathname;
    return decodeURIComponent(path.slice(path.lastIndexOf('/') + 1));
  } catch {
    return String(content || '').slice(String(content || '').lastIndexOf('/') + 1);
  }
}

function normalizeGame(game, fileName) {
  return {
    id: String(game.id || fileName.replace(/\.md$/i, '')),
    title: String(game.title || ''),
    date: String(game.date || ''),
    description: String(game.description || ''),
    cover: typeof game.cover === 'string' ? game.cover : undefined,
    location: typeof game.location === 'string' ? game.location : undefined,
    autoIllustration: game.autoIllustration === false ? false : undefined,
    characters: Array.isArray(game.characters) ? game.characters.map(value =>
      value && typeof value === 'object' ? { name: String(value.name || ''), picture: String(value.picture || '') } : String(value)) : [],
    charactersID: Array.isArray(game.charactersID) ? game.charactersID.map(String) : [],
    content: `${S3_BASE_URL}/${REWIND_PREFIX}/${encodeURIComponent(fileName)}`,
    public: game.public !== false,
    allowedUserIds: Array.isArray(game.allowedUserIds) ? game.allowedUserIds.map(String) : [],
    allowedTgIds: Array.isArray(game.allowedTgIds) ? game.allowedTgIds.map(String) : [],
  };
}

router.use(requireAuth, requireEditor);

router.get('/access', (req, res) => res.json({ success: true, allowed: true }));

router.post('/images', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '6mb' }), async (req, res) => {
  const bytes = req.body;
  const type = req.get('Content-Type');
  const valid = Buffer.isBuffer(bytes) && (
    (type === 'image/jpeg' && bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) ||
    (type === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) ||
    (type === 'image/webp' && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
  );
  if (!valid) return res.status(400).json({ error: 'Нужен файл JPEG, PNG или WebP' });
  const key = `${REWIND_PREFIX}/images/${require('node:crypto').randomUUID()}.${type.split('/')[1]}`;
  try {
    await createS3Client().send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: key, Body: bytes, ContentType: type }));
    res.status(201).json({ url: `${S3_BASE_URL}/${key}` });
  } catch (error) { sendError(res, error); }
});

router.get('/users', async (req, res) => {
  try {
    const [usersSnapshot, charactersSnapshot] = await Promise.all([
      admin.database().ref('users').once('value'),
      admin.database().ref('characters').once('value'),
    ]);
    const users = usersSnapshot.val() || {};
    const characters = charactersSnapshot.val() || {};
    const result = Object.entries(users).map(([tgId, user]) => {
      const userCharacters = characters[tgId] || {};
      const characterList = Array.isArray(userCharacters)
        ? userCharacters.map((character, index) => ({ id: String(character?.id || index + 1), name: character?.name || `Персонаж ${index + 1}`, picture: character?.picture }))
        : Object.entries(userCharacters).map(([id, character]) => ({ id: String(id), name: character?.name || `Персонаж ${id}`, picture: character?.picture }));
      return { tgId: String(tgId), displayName: user?.displayName || user?.username || tgId, username: user?.username || '', characters: characterList };
    });
    res.json({ success: true, users: result });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Could not load editor users' });
  }
});

router.get('/games', async (req, res) => {
  try {
    const manifest = JSON.parse(await readObject(createS3Client(), `${REWIND_PREFIX}/rewind.json`));
    res.json({ success: true, games: Array.isArray(manifest.games) ? manifest.games : [] });
  } catch (error) { sendError(res, error); }
});

router.get('/games/:gameId', async (req, res) => {
  try {
    const gameId = validateSegment(req.params.gameId, 'game id');
    const s3 = createS3Client();
    const manifest = JSON.parse(await readObject(s3, `${REWIND_PREFIX}/rewind.json`));
    const game = (manifest.games || []).find(item => String(item.id) === gameId);
    if (!game) return res.status(404).json({ success: false, error: 'Game not found' });
    const fileName = fileNameFromContent(game.content);
    const content = await readObject(s3, gameKey(fileName));
    res.json({ success: true, game, fileName, content });
  } catch (error) { sendError(res, error); }
});

router.put('/games/:gameId', async (req, res) => {
  try {
    const gameId = validateSegment(req.params.gameId, 'game id');
    const { game, content } = req.body || {};
    if (!game || typeof content !== 'string') return res.status(400).json({ success: false, error: 'game and content required' });
    const s3 = createS3Client();
    const manifest = JSON.parse(await readObject(s3, `${REWIND_PREFIX}/rewind.json`));
    const index = (manifest.games || []).findIndex(item => String(item.id) === gameId);
    if (index < 0) return res.status(404).json({ success: false, error: 'Game not found' });
    const current = manifest.games[index];
    const fileName = fileNameFromContent(current.content);
    await writeObject(s3, gameKey(fileName), content, 'text/markdown; charset=utf-8');
    manifest.games[index] = { ...current, ...normalizeGame({ ...current, ...game, id: gameId }, fileName) };
    delete manifest.games[index].allowedUsers;
    await writeObject(s3, `${REWIND_PREFIX}/rewind.json`, JSON.stringify(manifest, null, 2), 'application/json; charset=utf-8');
    res.json({ success: true, game: manifest.games[index] });
  } catch (error) { sendError(res, error); }
});

router.post('/games', async (req, res) => {
  try {
    const { game, fileName, content = '' } = req.body || {};
    const safeFileName = validateSegment(fileName, 'file name');
    if (!safeFileName.endsWith('.md')) return res.status(400).json({ success: false, error: 'Game file must end with .md' });
    if (!game?.id || typeof content !== 'string') return res.status(400).json({ success: false, error: 'game.id and content required' });
    const gameId = validateSegment(game.id, 'game id');
    const s3 = createS3Client();
    const manifest = JSON.parse(await readObject(s3, `${REWIND_PREFIX}/rewind.json`));
    if ((manifest.games || []).some(item => String(item.id) === gameId || fileNameFromContent(item.content) === safeFileName)) return res.status(409).json({ success: false, error: 'Game already exists' });
    await writeObject(s3, gameKey(safeFileName), content, 'text/markdown; charset=utf-8');
    const created = normalizeGame({ ...game, id: gameId }, safeFileName);
    manifest.games = [...(manifest.games || []), created];
    await writeObject(s3, `${REWIND_PREFIX}/rewind.json`, JSON.stringify(manifest, null, 2), 'application/json; charset=utf-8');
    res.status(201).json({ success: true, game: created });
  } catch (error) { sendError(res, error); }
});

module.exports = router;
