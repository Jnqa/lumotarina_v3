const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

// Synthetic RTDB JSON only. No admin SDK, credentials or real profile exports.
const fixture = {
  characters: {
    '11': [null, { id: 1, title: 'Old', inventory: [{ name: 'A' }], hp: 0 }],
    '22': { '13': { id: 13, name: 'B', extra: { flag: false } } }
  },
  users: {
    '11': { displayName: 'Excluded', characters: {
      '-pushA': { name: 'Old', id: 1, abilities: { Constitution: 3 } },
      '1': { name: 'Different', id: 1 }
    } },
    '33': { characters: { '-pushB': { name: 'B' } } }
  }
};

function snapshot(root) {
  const records = [];
  function collect(prefix, values) {
    for (const [key, value] of Object.entries(values || {})) {
      if (value != null) records.push([prefix + '/' + key, value]);
    }
  }
  for (const [owner, values] of Object.entries(root.characters)) {
    collect('characters/' + owner, values);
  }
  for (const [owner, user] of Object.entries(root.users)) {
    collect('users/' + owner + '/characters', user.characters);
  }
  return records;
}

const digest = text => createHash('sha256').update(text).digest('hex');
function restore(text, expected) {
  assert.equal(digest(text), expected, 'checksum mismatch');
  const restored = new Map();
  for (const [path, record] of JSON.parse(text)) {
    assert.ok(!restored.has(path), 'duplicate path');
    restored.set(path, record);
  }
  return restored;
}

test('restore both branches into an empty map without merging names, IDs or owners', () => {
  const original = snapshot(fixture);
  const text = JSON.stringify(original);
  const copy = restore(text, digest(text));
  assert.equal(copy.size, 5);
  assert.deepEqual([...copy], original);
  assert.ok(!text.includes('Excluded'));
  assert.equal(copy.get('characters/11/1').hp, 0);
  assert.equal(copy.get('users/11/characters/1').name, 'Different');
  assert.equal(copy.get('users/33/characters/-pushB').name, 'B');
  copy.get('characters/11/1').inventory.pop();
  assert.equal(fixture.characters['11'][1].inventory.length, 1);
});

test('reject changed bytes and duplicate source paths before using restored data', () => {
  const rows = snapshot(fixture);
  const text = JSON.stringify(rows);
  assert.throws(() => restore(text.slice(0, -1), digest(text)), /checksum mismatch/);
  const duplicate = JSON.stringify([...rows, rows[0]]);
  assert.throws(() => restore(duplicate, digest(duplicate)), /duplicate path/);
});
