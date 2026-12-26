const express = require('express');
const router = express.Router();
const fetch = require('node-fetch');

/**
 * S3/Storage helper for Lore content
 * Backend acts as proxy to avoid CORS issues
 */

// Base S3 URL from environment
const S3_BASE_URL = process.env.S3_BASE_URL || 'https://7871309f-1cc3-4e52-b3e7-0092c8fa743f.selstorage.ru';
const S3_LORE_PATH = '/lore/stories';
const S3_CITIES_PATH = '/media/cities';
const S3_WIKI_PATH = '/lore/wiki';
const WIKI_TYPE_FOLDERS = { home: 'home', character: 'characters', city: 'poi', building: 'buildings', clipping: 'clippings', timeline: 'timeline' };
// /s3/media/cities_list

/**
 * GET /get-lore/lore
 * Returns lore manifest JSON from S3
 */
router.get('/lore', async (req, res) => {
  try {
    const url = `${S3_BASE_URL}${S3_WIKI_PATH}/lore.json`;
    const response = await fetch(url);

    if (!response.ok) {
      return res.status(response.status).json({ 
        success: false, 
        error: `S3 returned ${response.status}` 
      });
    }

    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error('Failed to fetch lore manifest:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

async function fetchWikiJson(path, res) {
  try {
    const response = await fetch(`${S3_BASE_URL}${S3_WIKI_PATH}/${path}`);
    if (!response.ok) return res.status(response.status).json({ success: false, error: `S3 returned ${response.status}` });
    return res.json(await response.json());
  } catch (err) {
    console.error('Failed to fetch wiki data:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

async function readWikiCatalog() {
  const response = await fetch(`${S3_BASE_URL}${S3_WIKI_PATH}/index.json`, { timeout: 5000 });
  if (!response.ok) throw new Error(`S3 returned ${response.status}`);
  const catalog = await response.json();
  if (!Array.isArray(catalog?.pages)) throw new Error('Invalid wiki catalog');
  return catalog.pages;
}

/** GET /get-lore/wiki */
router.get('/wiki', (req, res) => fetchWikiJson('index.json', res));

/** GET /get-lore/wiki/:type */
router.get('/wiki/:type', (req, res) => fetchWikiJson(`${encodeURIComponent(req.params.type)}/index.json`, res));

/** GET /get-lore/wiki/:type/:fileName */
router.get('/wiki/:type/:fileName', async (req, res) => {
  try {
    const type = encodeURIComponent(WIKI_TYPE_FOLDERS[req.params.type] || req.params.type);
    const fileName = encodeURIComponent(req.params.fileName);
    const response = await fetch(`${S3_BASE_URL}${S3_WIKI_PATH}/${type}/${fileName}`);
    if (!response.ok) return res.status(response.status).json({ success: false, error: `S3 returned ${response.status}` });
    res.type('text/markdown').send(await response.text());
  } catch (err) {
    console.error('Failed to fetch wiki page:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /get-lore/books_list
 * Returns books list JSON (fetched from S3)
 */
router.get('/books_list', async (req, res) => {
  try {
    const url = `${S3_BASE_URL}${S3_LORE_PATH}/books_list.json`;
    const response = await fetch(url);
    
    if (!response.ok) {
      return res.status(response.status).json({ 
        success: false, 
        error: `S3 returned ${response.status}` 
      });
    }
    
    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error('Failed to fetch books_list:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /get-lore/cities_list
 * Returns cities list JSON with image paths (fetched from S3)
 * Structure: [{ id, name, nameEn, description, images[] }]
 */
router.get('/cities_list', async (req, res) => {
  try {
    const url = `${S3_BASE_URL}${S3_CITIES_PATH}/cities_list.json`;
    const response = await fetch(url);
    
    if (!response.ok) {
      return res.status(response.status).json({ 
        success: false, 
        error: `S3 returned ${response.status}` 
      });
    }
    
    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error('Failed to fetch cities_list:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /get-lore/book/:bookId
 * Returns specific book.json (fetched from S3)
 */
router.get('/book/:bookId', async (req, res) => {
  try {
    const { bookId } = req.params;
    if (!bookId) {
      return res.status(400).json({ success: false, error: 'bookId required' });
    }
    
    // Map bookId to folder name
    const bookFolderMap = {
      'judy-liu-stories': 'Judy_Lu'
      // Add more mappings as needed
    };
    
    const folderName = bookFolderMap[bookId] || bookId;
    const url = `${S3_BASE_URL}${S3_LORE_PATH}/${folderName}/book.json`;
    
    const response = await fetch(url);
    
    if (!response.ok) {
      return res.status(response.status).json({ 
        success: false, 
        error: `S3 returned ${response.status}` 
      });
    }
    
    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error('Failed to fetch book:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /get-lore/chapter/:bookId/:chapterId
 * Returns chapter content (fetched from S3)
 */
router.get('/chapter/:bookId/:chapterId', async (req, res) => {
  try {
    const { bookId, chapterId } = req.params;
    if (!bookId || !chapterId) {
      return res.status(400).json({ 
        success: false, 
        error: 'bookId and chapterId required' 
      });
    }
    
    const bookFolderMap = {
      'judy-liu-stories': 'Judy_Lu'
    };
    
    const folderName = bookFolderMap[bookId] || bookId;
    const url = `${S3_BASE_URL}${S3_LORE_PATH}/${folderName}/${chapterId}`;
    
    const response = await fetch(url);
    
    if (!response.ok) {
      return res.status(response.status).json({ 
        success: false, 
        error: `S3 returned ${response.status}` 
      });
    }
    
    const text = await response.text();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(text);
  } catch (err) {
    console.error('Failed to fetch chapter:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /get-lore/rewind
 * Returns rewind games list with access control info (fetched from S3)
 * Structure: { games: [{ id, title, date, description, characters[], content, public, allowedUserIds[], allowedTgIds[] }] }
 */
router.get('/rewind', async (req, res) => {
  try {
    const url = `${S3_BASE_URL}/rewind/rewind.json`;
    const response = await fetch(url);
    
    if (!response.ok) {
      return res.status(response.status).json({ 
        success: false, 
        error: `S3 returned ${response.status}` 
      });
    }
    
    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error('Failed to fetch rewind list:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
module.exports.readWikiCatalog = readWikiCatalog;
