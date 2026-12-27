const express = require('express');
const { S3Client, GetObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
const { requireAuth } = require('../auth');
const { repairMojibake, utf8Buffer } = require('../utils/textEncoding');

const router = express.Router();
const S3_BUCKET = process.env.S3_BUCKET || 'lumotarina-public';
const S3_PREFIX = 'lore/stories';
const WIKI_PREFIX = 'lore/wiki';
const WIKI_TYPE_FOLDERS = { home: 'home', character: 'characters', city: 'poi', building: 'buildings', clipping: 'clippings', timeline: 'timeline' };
const BOOK_FOLDER_MAP = { 'judy-liu-stories': 'Judy_Lu' };
const BOOKS_LIST_KEY = `${S3_PREFIX}/books_list.json`;
const STORY_FORMATS = new Set(['book', 'novella', 'short-story']);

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
    return res.status(403).json({ success: false, error: 'Lore editor access denied' });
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

function objectKey(bookId, fileName) {
  const safeBookId = validateSegment(bookId, 'book id');
  const folderName = BOOK_FOLDER_MAP[safeBookId] || safeBookId;
  return `${S3_PREFIX}/${folderName}/${validateSegment(fileName, 'file name')}`;
}

function wikiObjectKey(type, fileName) {
  const folder = WIKI_TYPE_FOLDERS[type] || type;
  return `${WIKI_PREFIX}/${validateSegment(folder, 'wiki type')}/${validateSegment(fileName, 'file name')}`;
}

function wikiIndexKey(type) {
  const folder = WIKI_TYPE_FOLDERS[type] || type;
  return `${WIKI_PREFIX}/${validateSegment(folder, 'wiki type')}/index.json`;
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
  res.status(status).json({ success: false, error: status === 500 ? 'Editor storage error' : error.message });
}

router.use(requireAuth, requireEditor);

router.get('/access', (req, res) => {
  res.json({ success: true, allowed: true });
});

router.get('/wiki', async (req, res) => {
  try {
    const data = JSON.parse(await readObject(createS3Client(), `${WIKI_PREFIX}/index.json`));
    res.json({ success: true, wiki: data });
  } catch (error) { sendError(res, error); }
});

router.get('/wiki/:type', async (req, res) => {
  try {
    const type = validateSegment(req.params.type, 'wiki type');
    const data = JSON.parse(await readObject(createS3Client(), wikiIndexKey(type)));
    res.json({ success: true, pages: data.pages || [] });
  } catch (error) { sendError(res, error); }
});

router.get('/wiki/:type/pages/:fileName', async (req, res) => {
  try {
    const content = await readObject(createS3Client(), wikiObjectKey(req.params.type, req.params.fileName));
    res.json({ success: true, content });
  } catch (error) { sendError(res, error); }
});

router.put('/wiki/:type/pages/:fileName', async (req, res) => {
  try {
    const content = typeof req.body.content === 'string' ? req.body.content : null;
    if (content === null) return res.status(400).json({ success: false, error: 'content required' });
    await writeObject(createS3Client(), wikiObjectKey(req.params.type, req.params.fileName), content, 'text/markdown; charset=utf-8');
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
});

router.post('/wiki/pages', async (req, res) => {
  try {
    const { type, fileName, content = '' } = req.body || {};
    const safeType = validateSegment(type, 'wiki type');
    const safeFileName = validateSegment(fileName, 'file name');
    if (!safeFileName.endsWith('.md')) return res.status(400).json({ success: false, error: 'file name must end with .md' });
    if (typeof content !== 'string') return res.status(400).json({ success: false, error: 'content must be a string' });
    const s3 = createS3Client();
    try { await readObject(s3, wikiObjectKey(safeType, safeFileName)); return res.status(409).json({ success: false, error: 'Wiki page already exists' }); } catch (error) { if (error.name !== 'NoSuchKey') throw error; }
    await writeObject(s3, wikiObjectKey(safeType, safeFileName), content, 'text/markdown; charset=utf-8');
    const page = { id: safeFileName, title: safeFileName.replace(/\.md$/i, ''), type: safeType, fileName: safeFileName };
    const categoryData = JSON.parse(await readObject(s3, wikiIndexKey(safeType)));
    categoryData.pages = [...(categoryData.pages || []), page];
    await writeObject(s3, wikiIndexKey(safeType), JSON.stringify(categoryData, null, 2), 'application/json; charset=utf-8');
    const rootKey = `${WIKI_PREFIX}/index.json`;
    const rootData = JSON.parse(await readObject(s3, rootKey));
    rootData.pages = [...(rootData.pages || []), page];
    await writeObject(s3, rootKey, JSON.stringify(rootData, null, 2), 'application/json; charset=utf-8');
    res.status(201).json({ success: true, page });
  } catch (error) { sendError(res, error); }
});

router.get('/books', async (req, res) => {
  try {
    const s3 = createS3Client();
    const data = JSON.parse(await readObject(s3, BOOKS_LIST_KEY));
    res.json({ success: true, books: data.books || [] });
  } catch (error) { sendError(res, error); }
});

router.put('/books/:bookId/format', async (req, res) => {
  try {
    const bookId = validateSegment(req.params.bookId, 'book id');
    const { format } = req.body || {};
    if (format !== null && !STORY_FORMATS.has(format)) {
      return res.status(400).json({ success: false, error: 'Выберите допустимый формат произведения' });
    }

    const s3 = createS3Client();
    const snapshot = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: BOOKS_LIST_KEY }));
    const catalog = JSON.parse(await snapshot.Body.transformToString('utf-8'));
    const entry = catalog.books.find(book => book.id === bookId);
    if (!entry) return res.status(404).json({ success: false, error: 'Произведение не найдено в каталоге' });
    if ((entry.format ?? null) === format) return res.json({ success: true, format });

    if (!snapshot.ETag) throw new Error('Missing catalog ETag');
    if (format === null) delete entry.format;
    else entry.format = format;

    await s3.send(new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: BOOKS_LIST_KEY,
      IfMatch: snapshot.ETag,
      Body: utf8Buffer(JSON.stringify(catalog, null, 2)),
      ContentType: 'application/json; charset=utf-8',
    }));
    res.json({ success: true, format });
  } catch (error) {
    if ([409, 412].includes(error.$metadata?.httpStatusCode)) {
      return res.status(409).json({ success: false, error: 'Каталог изменился во время сохранения. Повторите попытку.' });
    }
    sendError(res, error);
  }
});

router.get('/books/:bookId', async (req, res) => {
  try {
    const s3 = createS3Client();
    const bookId = validateSegment(req.params.bookId, 'book id');
    const folderName = BOOK_FOLDER_MAP[bookId] || bookId;
    const book = JSON.parse(await readObject(s3, `${S3_PREFIX}/${folderName}/book.json`));
    res.json({ success: true, book });
  } catch (error) { sendError(res, error); }
});

router.get('/books/:bookId/files/:fileName', async (req, res) => {
  try {
    const content = await readObject(createS3Client(), objectKey(req.params.bookId, req.params.fileName));
    res.json({ success: true, content });
  } catch (error) { sendError(res, error); }
});

router.put('/books/:bookId/files/:fileName', async (req, res) => {
  try {
    const content = typeof req.body.content === 'string' ? req.body.content : null;
    if (content === null) return res.status(400).json({ success: false, error: 'content required' });
    const fileName = validateSegment(req.params.fileName, 'file name');
    await writeObject(createS3Client(), objectKey(req.params.bookId, fileName), content, fileName.endsWith('.md') ? 'text/markdown; charset=utf-8' : undefined);
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
});

router.post('/books/:bookId/files', async (req, res) => {
  try {
    const { fileName, content = '' } = req.body;
    validateSegment(fileName, 'file name');
    if (typeof content !== 'string') return res.status(400).json({ success: false, error: 'content must be a string' });
    await writeObject(createS3Client(), objectKey(req.params.bookId, fileName), content, fileName.endsWith('.md') ? 'text/markdown; charset=utf-8' : undefined);
    res.status(201).json({ success: true });
  } catch (error) { sendError(res, error); }
});

router.post('/books/:bookId/chapters', async (req, res) => {
  try {
    const { fileName, title, content = '' } = req.body;
    const bookId = validateSegment(req.params.bookId, 'book id');
    validateSegment(fileName, 'file name');
    if (!title || typeof content !== 'string') return res.status(400).json({ success: false, error: 'title and content required' });

    const s3 = createS3Client();
    const folderName = BOOK_FOLDER_MAP[bookId] || bookId;
    const bookKey = `${S3_PREFIX}/${folderName}/book.json`;
    const book = JSON.parse(await readObject(s3, bookKey));
    const chapters = Array.isArray(book.chapters) ? book.chapters : [];
    if (chapters.some(chapter => chapter.id === fileName || chapter.url === fileName)) {
      return res.status(409).json({ success: false, error: 'Chapter already exists' });
    }

    await writeObject(s3, objectKey(bookId, fileName), content, 'text/markdown; charset=utf-8');
    chapters.push({ id: fileName, order: chapters.length + 1, title, url: fileName });
    book.chapters = chapters;
    await writeObject(s3, bookKey, JSON.stringify(book, null, 2), 'application/json; charset=utf-8');
    res.status(201).json({ success: true, chapter: chapters[chapters.length - 1] });
  } catch (error) { sendError(res, error); }
});

module.exports = router;
