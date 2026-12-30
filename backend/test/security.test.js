const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = randomUUID() + randomUUID();
process.env.ADMIN_PANEL_PASSWORD = randomUUID();
process.env.MASTERS = '[22]';
process.env.ADMINS = '[33]';
process.env.NODE_ENV = 'test';
process.env.CORS_ORIGIN = 'https://frontend.invalid';
const clone = value => value == null ? null : structuredClone(value);
const db = {
  users: { 11: { username: 'test-player', displayName: 'Player', color: 'blue', passwordHash: bcrypt.hashSync('mock-password-123', 4), internal: 'not public', lucoins: 7 },
    22: { displayName: 'Master' }, 33: { displayName: 'Admin' } },
  notes: { 11: { n1: { id: 'n1', title: 'private', type: 'note' } } },
  note_tags: { 11: { t1: { id: 't1', name: 'tag' } } },
  magicLinkUses: {},
};
let readCount = 0, writeCount = 0, nextKey = 0;
const parts = path => path.split('/').filter(Boolean);
function get(path) { return parts(path).reduce((parent, key) => parent?.[key], db) ?? null; }
function set(path, value) {
  const keys = parts(path), key = keys.pop();
  let parent = db;
  for (const part of keys) { parent[part] ||= {}; parent = parent[part]; }
  if (value == null) delete parent[key];
  else parent[key] = clone(value);
  writeCount++;
}
const snapshot = value => ({ exists: () => value != null, val: () => clone(value) });
function ref(path) {
  return {
    key: parts(path).at(-1),
    once: async () => { readCount++; return snapshot(get(path)); },
    set: async value => set(path, value),
    update: async patch => set(path, { ...get(path), ...patch }),
    remove: async () => set(path, null),
    push: async () => ref(path + '/generated' + (++nextKey)),
    transaction: async change => {
      const next = change(clone(get(path)));
      if (next !== undefined) set(path, next);
      return { committed: next !== undefined, snapshot: snapshot(get(path)) };
    },
    orderByChild: field => ({ equalTo: expected => ({
      once: async () => {
        readCount++;
        const selected = Object.fromEntries(Object.entries(get(path) || {}).filter(([, data]) => data[field] === expected));
        return snapshot(Object.keys(selected).length ? selected : null);
      }
    }) }),
  };
}
// Stub Firebase before loading index. Requiring the server must not load .env or initialize the real SDK.
const sdk = require.resolve('firebase-admin');
require.cache[sdk] = { loaded: true, exports: { database: () => ({ ref }) } };
const app = require('../index');
let server, base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());
const session = actor => jwt.sign({ tgId: actor, type: 'session' }, process.env.JWT_SECRET, { expiresIn: '1h', algorithm: 'HS256' });
async function request(method, path, actor, body, extras = {}) {
  const headers = { 'Content-Type': 'application/json', ...extras.headers };
  if (actor) headers.Cookie = 'session=' + session(actor);
  const response = await fetch(base + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  let data;
  try { data = await response.json(); } catch {}
  return { status: response.status, data, headers: response.headers };
}

test('anonymous and cross-account requests are rejected before reading or writing data', async () => {
  const start = [readCount, writeCount];
  for (const [method, path] of [
    ['GET', '/profile/11'], ['POST', '/profile/11'], ['PATCH', '/profile/11'], ['DELETE', '/profile/11'],
    ['GET', '/notes/11'], ['GET', '/notes/11/n1'], ['POST', '/notes/11'], ['PUT', '/notes/11/n1'],
    ['DELETE', '/notes/11/n1'], ['GET', '/note_tags/11'], ['POST', '/note_tags/11'],
  ]) {
    const body = ['POST','PUT','PATCH'].includes(method) ? { title: 'changed' } : undefined;
    assert.equal((await request(method, path, null, body)).status, 401, method + path);
    assert.equal((await request(method, path, 55, body)).status, 403, method + path);
  }
  assert.equal((await request('GET', '/users')).status, 401);
  assert.equal((await request('GET', '/users', 11)).status, 403);
  assert.equal((await request('GET', '/notes/11', 22)).status, 403);
  assert.equal((await request('GET', '/profile/11%2FpasswordHash', 33)).status, 400);
  assert.equal((await request('GET', '/notes/11/n1%2Fprivate', 11)).status, 400);
  assert.deepEqual([readCount, writeCount], start);
});

test('profile DTO and patch keep server-owned password and other private fields safe', async () => {
  const own = await request('GET', '/profile/11', 11);
  assert.equal(own.status, 200);
  assert.equal(own.headers.get('cache-control'), 'no-store');
  assert.equal(own.data.passwordHash, undefined);
  assert.equal(own.data.internal, undefined);
  const publicView = await request('GET', '/auth/user/11');
  assert.deepEqual(publicView.data, { displayName: 'Player', color: 'blue' });
  const list = await request('GET', '/users', 22);
  assert.equal(list.status, 200);
  assert.deepEqual(list.data['11'], { displayName: 'Player', color: 'blue' });
  assert.equal((await request('PATCH', '/profile/11', 11, { passwordHash: 'replacement' })).status, 400);
  assert.equal((await request('PATCH', '/profile/11', 11, { role: 'admin' })).status, 400);
  assert.equal((await request('PATCH', '/profile/11', 11, { lucoins: 999 })).status, 400);
  const oldHash = db.users['11'].passwordHash;
  assert.equal((await request('POST', '/profile/11', 11, { displayName: 'Renamed' })).status, 200);
  assert.equal(db.users['11'].passwordHash, oldHash);
  assert.equal(db.users['11'].lucoins, 7);
  assert.equal(db.users['11'].internal, 'not public');
  assert.equal((await request('PATCH', '/profile/11', 33, { color: 'green' })).status, 200);
});

test('notes CRUD and tags remain functional for owner only; reserved metadata is preserved', async () => {
  assert.equal((await request('GET', '/notes/11', 11)).data[0].title, 'private');
  const create = await request('POST', '/notes/11', 11, { title: 'new', type: 'note', id: 'forged', createdAt: 0 });
  assert.equal(create.status, 201);
  assert.notEqual(create.data.id, 'forged');
  assert.ok(create.data.createdAt > 0);
  const path = '/notes/11/' + create.data.id;
  const update = await request('PUT', path, 11, { ...create.data, description: 'text', createdAt: 0, id: 'bad' });
  assert.equal(update.status, 200);
  assert.equal(update.data.id, create.data.id);
  assert.equal(update.data.createdAt, create.data.createdAt);
  assert.equal(update.data.description, 'text');
  assert.equal((await request('DELETE', path, 11)).status, 200);
  assert.equal((await request('GET', path, 11)).status, 404);
  assert.equal((await request('POST', '/note_tags/11', 11, { name: 'new tag' })).status, 201);
});

test('admin password cannot be passed in query; DTO excludes hashes and admin mutation is scoped', async () => {
  assert.equal((await request('GET', '/admin/users?password=' + encodeURIComponent(process.env.ADMIN_PANEL_PASSWORD))).status, 405);
  assert.equal((await request('POST', '/admin/users')).status, 401);
  assert.equal((await request('POST', '/admin/users?password=' + encodeURIComponent(process.env.ADMIN_PANEL_PASSWORD), null, {})).status, 401);
  const data = await request('POST', '/admin/users', null, { password: process.env.ADMIN_PANEL_PASSWORD });
  assert.equal(data.status, 200);
  const player = data.data.users.find(u => u.tg_id === '11');
  assert.equal(player.username, 'test-player');
  assert.equal(player.passwordHash, undefined);
  assert.equal(player.internal, undefined);
  assert.equal((await request('POST','/admin/create-user', null, { password: process.env.ADMIN_PANEL_PASSWORD, user: { tg_id: '11/evil', displayName: 'invalid' } })).status, 400);
});

test('magic links are scoped, single-use, and cannot act as session cookies', async () => {
  const response = await request('POST', '/admin/generate-magic-link', null, { password: process.env.ADMIN_PANEL_PASSWORD, tg_id: '11' });
  assert.equal(response.status, 200);
  const token = response.data.token;
  assert.equal((await request('GET','/auth/me',null,undefined,{headers:{ Cookie: 'session=' + token }})).status,401);
  assert.equal((await request('POST','/auth/token',null,{token:session(11)})).status,401);
  const legacyMagic=jwt.sign({tg_id:'11',type:'magic_link'},process.env.JWT_SECRET,{expiresIn:'1h'});
  assert.equal((await request('POST','/auth/token',null,{token:legacyMagic})).status,401);
  const redeemed = await request('POST','/auth/token',null,{ token });
  assert.equal(redeemed.status,200);
  const cookie = redeemed.headers.get('set-cookie');
  assert.ok(cookie.includes('HttpOnly'));
  assert.ok(cookie.includes('SameSite=Strict'));
  assert.equal((await request('GET','/auth/me',null,undefined,{headers:{Cookie:cookie.split(';')[0]}})).status,200);
  assert.equal((await request('POST','/auth/token',null,{token})).status,401);
  const legacySession=jwt.sign({tgId:'11'},process.env.JWT_SECRET,{expiresIn:'1h'});
  assert.equal((await request('GET','/auth/me',null,undefined,{headers:{Cookie:'session='+legacySession}})).status,200);
  const unexpiring=jwt.sign({tgId:'11'},process.env.JWT_SECRET);
  assert.equal((await request('GET','/auth/me',null,undefined,{headers:{Cookie:'session='+unexpiring}})).status,401);
});

test('password auth still works; disallowed origin, removed ChatAPI, and admin limits fail closed', async () => {
  const login = await request('POST','/auth/login-password',null,{username:'test-player',password:'mock-password-123'});
  assert.equal(login.status,200);
  assert.equal((await request('POST','/auth/login-password',null,{username:'test-player',password:'wrong'})).status,401);
  assert.equal((await request('PATCH','/profile/11',11,{color:'other'},{headers:{Origin:'https://malicious.invalid'}})).status,403);
  assert.equal((await request('POST','/chatapi',null,{prompt:'never proxied'})).status,404);
  let limitReached=false;
  for(let i=0;i<40;i++){
    const result=await request('POST','/admin/verify-password',null,{password:'incorrect'});
    if(result.status===429){limitReached=true;assert.ok(result.headers.get('retry-after'));break}
    assert.equal(result.status,401);
  }
  assert.ok(limitReached);
});
