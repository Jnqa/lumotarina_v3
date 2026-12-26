const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createRequire } = require('node:module');
const fs = require('node:fs');

test('Журнал: права, загрузка иллюстрации, создание, повторное чтение и правка', async t => {
  const files = new Map([['rewind/rewind.json', Buffer.from('{"games":[]}')]]);
  let fail = false;
  class Command { constructor(input) { this.input = input; } }
  class S3Client {
    async send({ input }) {
      if (input.Body) {
        if (fail) throw Error('write failed');
        files.set(input.Key, input.Body);
      } else {
        return { Body: { transformToString: async () => files.get(input.Key).toString() } };
      }
    }
  }
  const path = require.resolve('../routes/rewindEditor');
  const local = createRequire(path);
  const auth = { requireAuth(req, res, next) {
    if (!req.get('x-user')) return res.sendStatus(401);
    req.user = { tgId: req.get('x-user') };
    next();
  } };
  const mocks = { '../auth': auth, 'firebase-admin': {}, '@aws-sdk/client-s3': {
    S3Client, PutObjectCommand: Command, GetObjectCommand: Command,
  } };
  const mod = {};
  const env = { EDITOR_USERS: 'editor', S3_ENDPOINT: 'invalid', S3_ACCESS_KEY: 'test', S3_SECRET_KEY: 'test', S3_BASE_URL: 'https://fixture.invalid' };
  const load = require('node:vm').compileFunction(fs.readFileSync(path, 'utf8'), ['module', 'require', 'process']);
  load(mod, id => mocks[id] || local(id), { env });
  const server = express().use(express.json(), mod.exports).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const call = (route, method = 'GET', data, user = 'editor') => fetch('http://127.0.0.1:' + server.address().port + route, {
    method, headers: { 'x-user': user, 'Content-Type': Buffer.isBuffer(data) ? 'image/png' : 'application/json' },
    body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
  });
  for (const [user, status] of [['', 401], ['other', 403]]) {
    assert.equal((await call('/games', 'POST', {}, user)).status, status);
    assert.equal((await call('/games/a', 'PUT', {}, user)).status, status);
    assert.equal((await call('/images', 'POST', Buffer.from('x'), user)).status, status);
  }
  assert.equal((await call('/images', 'POST', Buffer.from('wrong'))).status, 400);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
  const upload = await call('/images', 'POST', png);
  assert.equal(upload.status, 201);
  const { url } = await upload.json();
  assert.deepEqual(files.get(new URL(url).pathname.slice(1)), png);
  const game = { id: 'a', date: '2026-02-21', title: 'Красная Пирамида', cover: url, location: 'Сауркельм', characters: ['Алита'], charactersID: ['x.y'], public: false, allowedUserIds: ['x'] };
  const data = { game, content: '![Гримёрная](' + url + ')', fileName: 'a.md' };
  assert.equal((await call('/games', 'POST', data)).status, 201);
  assert.equal((await call('/games', 'POST', data)).status, 409);
  const read = async () => (await call('/games/a')).json();
  const first = await read();
  for (const key of Object.keys(game)) assert.deepEqual(first.game[key], game[key]);
  assert.equal(first.content, data.content);
  data.content += '\n\nПродолжение';
  data.game.cover = '/other.webp';
  fail = true;
  assert.equal((await call('/games/a', 'PUT', data)).status, 500);
  assert.deepEqual(await read(), first);
  fail = false;
  assert.equal((await call('/games/a', 'PUT', data)).status, 200);
  assert.equal((await read()).content, data.content);
  assert.equal((await read()).game.cover, '/other.webp');
});
