const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { calculateCharacter } = require('../services/characterCalculator');

process.env.JWT_SECRET = require('node:crypto').randomUUID();
process.env.MASTERS = '[22]';
process.env.ADMINS = '33,44';

const rows = new Map();
let reads = 0;
function ref(path) {
  const snapshot = value => ({ val: () => value, exists: () => value != null });
  return {
    child: key => ref(path + '/' + key),
    async once() {
      reads++;
      if (path === 'characters/11') return snapshot({ 4: { name: 'Legacy' } });
      return snapshot(rows.get(path));
    },
    async transaction(change) {
      const next = change(rows.get(path) ?? null);
      if (next === null) rows.delete(path);
      else if (next !== undefined) rows.set(path, next);
      return { committed: next !== undefined, snapshot: snapshot(rows.get(path)) };
    },
    async set(value) { rows.set(path, value); },
    async update(patch) { rows.set(path, { ...rows.get(path), ...patch }); },
    async remove() { rows.delete(path); }
  };
}

// Replace the SDK before loading the router. No Firebase app or dotenv bootstrap.
const sdk = require.resolve('firebase-admin');
require.cache[sdk] = { loaded: true, exports: { database: () => ({ ref }) } };
const app = express();
app.use(require('cookie-parser')());
app.use('/profile', require('../profile.js'));
app.use('/characters', require('../characters.js'));
let server, base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/characters/user/11';
});
after(() => server.close());

function revision(key, owner = '11') {
  return rows.get('characters/' + owner + '/' + key)?._revision ?? JSON.stringify([owner, key]);
}

async function call(method, suffix, actor, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (actor) headers.Cookie = 'session=' + jwt.sign({ tgId: actor }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const response = await fetch(base + suffix, { method, headers, body: JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}

test('all nine write routes require a session and reject an unrelated player', async () => {
  for (const [method, suffix] of [
    ['POST', ''], ['PUT', '/4'], ['DELETE', '/4'], ['POST', '/4/note'],
    ['POST', '/4/picture'], ['POST', '/4/items'], ['POST', '/4/inventory'],
    ['DELETE', '/4/items/0'], ['DELETE', '/4/inventory/0']
  ]) {
    assert.equal((await call(method, suffix, null, { item: 'a' })).status, 401);
    assert.equal((await call(method, suffix, 55, { item: 'a' })).status, 403);
  }
  assert.equal(rows.size, 0);
  assert.equal(reads, 0);
});

test('same stale snapshot, distinct IDs, numeric stored IDs and string response IDs', async () => {
  const results = await Promise.all(['A', 'B'].map(name => call('POST', '', 11, { name, id: 4 })));
  assert.deepEqual(results.map(r => r.data.id).sort(), ['5', '6']);
  for (const [i, result] of results.entries()) {
    const id = result.data.id;
    assert.deepEqual(rows.get('characters/11/' + id), { name: ['A', 'B'][i], id: Number(id), _revision: result.data._revision });
  }
});

test('master edit preserves legacy fields, owner reads back, admin deletes', async () => {
  rows.set('characters/11/7', { title: 'Old', extra: 8 });
  assert.equal((await call('PUT', '/7', 22, { hpMax: 10, _revision: revision('7') })).status, 200);
  assert.equal((await call('DELETE', '/7', 22)).status, 403);
  const { data } = await call('GET', '/7', '11');
  assert.equal(data.extra, 8);
  assert.equal(data.totalMaxHP, 10);
  assert.equal((await call('DELETE', '/7', 33, { _revision: data._revision })).status, 200);
  assert.equal(rows.has('characters/11/7'), false);
});

test('private reads require the owner or an authorized room role; rewind keeps its public projection', async () => {
  rows.set('characters/11/97', { name: 'Герой', picture: 'portrait.jpg', hp: 2, note: 'Личная запись' });
  for (const suffix of ['', '/97', '/97/note', '/97/items', '/97/picture', '/97?fields=name,note']) {
    assert.equal((await call('GET', suffix, null)).status, 401);
    assert.equal((await call('GET', suffix, 55)).status, 403);
  }
  for (const actor of [11, 22, 33]) {
    const result = await call('GET', '/97', actor);
    assert.equal(result.status, 200);
    assert.equal(result.data.note, 'Личная запись');
  }
  const projection = await call('GET', '/97?fields=name,picture', null);
  assert.equal(projection.status, 200);
  assert.deepEqual(projection.data, { name: 'Герой', picture: 'portrait.jpg' });
  const list = new URL('/characters/list', base);
  assert.equal((await fetch(list)).status, 401);
  assert.equal((await fetch(list, { headers: { Cookie: 'session=' + jwt.sign({ tgId: 11 }, process.env.JWT_SECRET, { expiresIn: '1h' }) } })).status, 403);
});

test('inventory aliases, invalid index and missing records', async () => {
  rows.set('characters/11/8', { inventory: ['A'] });
  assert.equal((await call('POST', '/8/items', '11', { item: 'B', _revision: revision('8') })).status, 200);
  assert.equal((await call('DELETE', '/8/inventory/0x', 11)).status, 400);
  assert.equal((await call('DELETE', '/8/items/8', 11, { _revision: revision('8') })).status, 409);
  assert.deepEqual(rows.get('characters/11/8').inventory, ['A', 'B']);
  assert.equal((await call('DELETE', '/8/inventory/0', 11, { _revision: revision('8') })).status, 200);
  assert.deepEqual(rows.get('characters/11/8').inventory, ['B']);
  assert.equal((await call('POST', '/99/note', 11, { note: 'test', _revision: revision('99') })).status, 404);
});

test('story choices sum modifiers and deduplicate classes and tags', () => {
  const questions = [1, 2, 3].map(id => ({ id, options: [{ id: 'a', text: 'A',
    effects: { abilities: { Constitution: id }, tags: ['t'], classes: ['c'], lucoins: 2 }
  }] }));
  const result = calculateCharacter(questions, { 1: 'a', 2: 'a', 3: 'unknown' });
  assert.equal(result.answers.length, 2);
  assert.deepEqual(result.abilities, { Constitution: 3 });
  assert.deepEqual(result.tags, ['t']);
  assert.deepEqual(result.classes, ['c']);
  assert.equal(result.lucoins, 4);
});

test('allocation stops on repeated collisions without overwriting existing records', async () => {
  for (let id = 5; id <= 20; id++) rows.set('characters/11/' + id, { name: 'Existing' });
  assert.equal((await call('POST', '', 11, { name: 'New' })).status, 409);
  for (let id = 5; id <= 20; id++) assert.equal(rows.get('characters/11/' + id).name, 'Existing');
});

test('server-listed master edits across owners and campaigns, player stays scoped', async () => {
  for (const owner of ['71', '72']) {
    const path = 'characters/' + owner + '/3';
    rows.set(path, { campaign: owner, hp: 3 });
    for (const actor of [11, 22, 33]) {
      const response = await fetch(base.replace(/11$/, owner) + '/3', {
        method: 'PUT',
        headers: {
          Cookie: 'session=' + jwt.sign({ tgId: actor }, process.env.JWT_SECRET, { expiresIn: '1h' }),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ hp: actor, _revision: revision('3', owner) })
      });
      assert.equal(response.status, actor === 11 ? 403 : 200);
      assert.equal(rows.get(path).campaign, owner);
      assert.equal(rows.get(path).hp, actor === 11 ? 3 : actor);
    }
  }
});

test('one concurrent writer wins, second explicitly rebases after rereading', async () => {
  const path = 'characters/11/31';
  rows.set(path, { title: 'Legacy', hp: 1, note: '' });
  const { data } = await call('GET', '/31', 11);
  const patches = [{ note: 'new' }, { hp: 2 }];
  const results = await Promise.all(patches.map((patch, i) =>
    call('PUT', '/31', [11, 22][i], { ...patch, _revision: data._revision })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const lost = results.findIndex(r => r.status === 409);
  const fresh = (await call('GET', '/31', 11)).data;
  assert.notEqual(fresh._revision, data._revision);
  assert.equal((await call('PUT', '/31', [11, 22][lost], {
    ...patches[lost], _revision: fresh._revision
  })).status, 200);
  assert.deepEqual(rows.get(path), { title: 'Legacy', hp: 2, note: 'new', _revision: revision('31') });
});

test('profile CRUD stays separate from character creation', async () => {
  const url = new URL('/profile/88', base);
  const request = (method, body, suffix = '') => fetch(url.href + suffix, {
    method, headers: { 'Content-Type': 'application/json', Cookie: 'session=' + jwt.sign({ tgId: 88 }, process.env.JWT_SECRET, { expiresIn: '1h' }) }, body: JSON.stringify(body)
  });
  assert.equal((await request('POST', { name: 'Old' }, '/characters')).status, 404);
  assert.equal((await request('POST', { displayName: 'Owner', color: 'blue' })).status, 200);
  assert.equal((await request('PATCH', { color: 'green' })).status, 200);
  assert.deepEqual(await (await request('GET')).json(), { displayName: 'Owner', color: 'green' });
  rows.set('characters/88/1', { name: 'Active' });
  assert.equal((await request('DELETE')).status, 200);
  assert.equal(rows.has('users/88'), false);
  assert.deepEqual(rows.get('characters/88/1'), { name: 'Active' });
});

test('stale sheet cannot undo master HP, missing revision is rejected', async () => {
  const path = 'characters/11/41';
  rows.set(path, { hp: 9 });
  const old = (await call('GET', '/41', 11)).data;
  assert.equal((await call('PUT', '/41', 22, { hp: 4, _revision: old._revision })).status, 200);
  assert.equal((await call('PUT', '/41', 11, { ...old, note: 'stale' })).status, 409);
  assert.equal((await call('PUT', '/41', 11, { hp: 9 })).status, 428);
  assert.equal((await call('DELETE', '/41', 11, old)).status, 409);
  assert.equal(rows.get(path).hp, 4);
  assert.equal(rows.get(path).note, undefined);
});

test('late update never recreates a deleted character or edits a reused ID', async () => {
  const path = 'characters/11/5';
  rows.set(path, { name: 'Old' });
  const old = (await call('GET', '/5', 11)).data;
  assert.equal((await call('DELETE', '/5', 11, old)).status, 200);
  assert.equal((await call('PUT', '/5', 11, old)).status, 404);
  assert.equal(rows.has(path), false);
  const created = await call('POST', '', 11, { name: 'New', _revision: old._revision });
  assert.equal(created.data.id, '5');
  assert.notEqual(created.data._revision, old._revision);
  assert.equal((await call('PUT', '/5', 11, old)).status, 409);
  assert.equal(rows.get(path).name, 'New');
});

test('note, portrait and inventory share the character revision', async () => {
  const path = 'characters/11/42';
  rows.set(path, { inventory: ['A', 'B'] });
  const old = (await call('GET', '/42/note', 11)).data;
  const write = await call('POST', '/42/note', 11, { ...old, note: 'new' });
  assert.equal(write.status, 200);
  assert.equal((await call('POST', '/42/picture', 11, { ...old, picture: 'a' })).status, 409);
  const portrait = await call('POST', '/42/picture', 11, { _revision: write.data._revision, picture: 'a' });
  assert.equal(portrait.status, 200);
  assert.equal((await call('DELETE', '/42/items/0', 11, portrait.data)).status, 200);
  assert.equal((await call('DELETE', '/42/items/0', 11, portrait.data)).status, 409);
  assert.deepEqual(rows.get(path).inventory, ['B']);
});
