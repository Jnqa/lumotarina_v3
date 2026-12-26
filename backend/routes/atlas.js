const express = require('express');
const { readSession, requireAuth } = require('../auth');
const { isMaster } = require('../masterRole');

const worlds = ['noktarina', 'lumotarina'];
const types = ['region', 'sea', 'city', 'settlement', 'forest', 'river', 'landmark'];
const icons = ['auto', 'none', 'dot', 'city', 'tree', 'water', 'star', 'ruins', 'port'];
const markId = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

function parseMark(body) {
  if (!body || typeof body !== 'object') return null;
  const { x, y, title, type, icon, minZoom, visible, wiki } = body;
  if (![x, y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)
    || typeof title !== 'string' || !title.trim() || title.trim().length > 100
    || /[\x00-\x1f\x7f]/.test(title) || !types.includes(type) || !icons.includes(icon)
    || !Number.isInteger(minZoom) || minZoom < 100 || minZoom > 1000 || typeof visible !== 'boolean') return null;
  if (wiki !== null && (
    typeof wiki?.type !== 'string' || !/^[a-z0-9_-]{1,50}$/i.test(wiki.type)
    || typeof wiki.fileName !== 'string' || !/^[^/\\\x00-\x1f\x7f]{1,240}\.md$/i.test(wiki.fileName)
  )) return null;
  return { x, y, title: title.trim(), type, icon, minZoom, visible,
    wiki: wiki && { type: wiki.type, fileName: wiki.fileName } };
}

function requireMaster(req, res, next) {
  if (!isMaster(req.user?.tgId)) return res.status(403).json({ error: 'Редактор доступен мастеру.' });
  next();
}

function createAtlasRouter({ maps, readWikiCatalog }) {
  const router = express.Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  router.get('/', async (req, res, next) => {
    let canEdit = false;
    try {
      canEdit = isMaster(readSession(req)?.tgId);
    } catch {
      // Просроченная сессия оставляет доступ к общедоступной карте.
    }
    try {
      const snapshot = await maps().once('value');
      const data = snapshot.val() || {};
      const marks = worlds.flatMap(world => Object.entries(data[world] || {})
        .filter(([, mark]) => mark.visible === true || canEdit)
        .map(([id, mark]) => ({ ...mark, world, id, wiki: mark.wiki ?? null })));
      res.json({ canEdit, marks });
    } catch (error) {
      next(error);
    }
  });

  router.use('/:world/:id', requireAuth, requireMaster, (req, res, next) => {
    if (!worlds.includes(req.params.world) || !markId.test(req.params.id)) {
      return res.status(400).json({ error: 'Некорректный мир или идентификатор метки.' });
    }
    next();
  });

  async function changeMark(req, res, next) {
    const deleting = req.method === 'DELETE';
    const revision = req.body?.revision;
    const mark = deleting ? null : parseMark(req.body);
    if (!Number.isSafeInteger(revision) || revision < (deleting ? 1 : 0) || (!deleting && !mark)) {
      return res.status(400).json({ error: 'Проверьте поля и масштаб метки.' });
    }
    const { world, id } = req.params;

    try {
      if (mark?.wiki) {
        let pages;
        try {
          pages = await readWikiCatalog();
        } catch {
          return res.status(503).json({ error: 'Каталог Вики временно недоступен. Повторите сохранение.' });
        }
        if (!pages.some(page => page.type === mark.wiki.type && page.fileName === mark.wiki.fileName)) {
          return res.status(422).json({ error: 'Связанная статья отсутствует в каталоге Вики.' });
        }
      }
      const updated = mark && { ...mark, revision: revision + 1 };
      const ref = maps().child(world).child(id);
      // Разовое чтение отключает подписку и может очистить кэш до начала транзакции.
      const keepCached = () => {};
      let result;
      ref.on('value', keepCached);
      try {
        await ref.once('value');
        result = await ref.transaction(current => {
          if ((current?.revision ?? 0) !== revision) return undefined;
          return updated;
        }, undefined, false);
      } finally {
        ref.off('value', keepCached);
      }
      if (!result.committed) {
        return res.status(409).json({ error: 'Метка уже изменилась. Закройте черновик и откройте актуальную версию.' });
      }
      if (deleting) return res.sendStatus(204);
      res.status(revision === 0 ? 201 : 200).json({ ...updated, world, id });
    } catch (error) {
      next(error);
    }
  }

  router.put('/:world/:id', changeMark);
  router.delete('/:world/:id', changeMark);
  router.use((error, _req, res, _next) => {
    console.error('Atlas storage request failed:', error.code || error.name);
    res.status(500).json({ error: 'Хранилище атласа временно недоступно.' });
  });
  return router;
}

module.exports = { createAtlasRouter };
