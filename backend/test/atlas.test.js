const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const test = require('node:test');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = randomUUID();
process.env.MASTERS = '[22]';
const { createAtlasRouter } = require('../routes/atlas');

test('atlas edits existing marks with a cold Firebase cache and keeps revision checks', async t => {
  const id = randomUUID();
  let mark = { title: 'Тестовый город', type: 'city', icon: 'city', x: 0.3, y: 0.4,
    minZoom: 165, visible: true, wiki: null, revision: 1 };
  let failWrite = false;
  const listeners = new Set();
  const markRef = {
    on(_event, callback) { listeners.add(callback); },
    off(_event, callback) { assert.equal(listeners.delete(callback), true); },
    once: async () => ({ val: () => mark }),
    async transaction(update) {
      // A one-shot read discards the SDK cache when its last listener detaches.
      let next = update(listeners.size ? mark : null);
      if (!listeners.size && mark != null && next !== undefined) next = update(mark);
      if (next === undefined) return { committed: false };
      if (failWrite) throw new Error('Simulated write failure');
      mark = next;
      return { committed: true };
    },
  };
  const maps = () => ({
    child: () => ({ child: () => markRef }),
    once: async () => ({ val: () => ({ noktarina: mark ? { [id]: mark } : {} }) }),
  });
  const app = express();
  app.use(express.json(), require('cookie-parser')());
  app.use('/atlas', createAtlasRouter({ maps }));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');

  const atlas = `http://127.0.0.1:${server.address().port}/atlas`;
  const cookie = `session=${jwt.sign({ tgId: 22 }, process.env.JWT_SECRET, { expiresIn: '1h' })}`;
  async function change(method, body) {
    const response = await fetch(`${atlas}/noktarina/${id}`, {
      method, headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(listeners.size, 0);
    return response.status;
  }
  async function readMarks() {
    const response = await fetch(atlas, { headers: { Cookie: cookie }, cache: 'no-store' });
    assert.equal(response.status, 200);
    return (await response.json()).marks;
  }

  const [original] = await readMarks();
  const edited = { ...original, x: 0.7, minZoom: 100 };
  assert.equal(await change('PUT', edited), 200);
  const [saved] = await readMarks();
  assert.deepEqual(saved, { ...edited, revision: 2 });
  assert.equal(await change('PUT', original), 409);
  assert.equal(await change('DELETE', { revision: original.revision }), 409);

  failWrite = true;
  assert.equal(await change('PUT', { ...saved, x: 0.9 }), 500);
  assert.deepEqual(await readMarks(), [saved]);
  failWrite = false;
  assert.equal(await change('DELETE', { revision: saved.revision }), 204);
  assert.deepEqual(await readMarks(), []);
});
