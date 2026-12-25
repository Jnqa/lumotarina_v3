const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

// Exercise one render and its mount effects, then click the real refresh handler.
const source = fs.readFileSync(require.resolve('../src/MasterRoom.tsx'), 'utf8')
  .replaceAll('import.meta', '({})');
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX
}});

function mount(master = true) {
  const calls = [], effects = [];
  let refresh;
  function jsx(type, props) {
    if (type === 'button' && props.children === 'Обновить') refresh = props.onClick;
    return null;
  }
  const modules = {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: {
      useState: init => [typeof init === 'function' ? init() : init, () => {}],
      useEffect: fn => effects.push(fn)
    }
  };
  const context = {
    exports: {}, require: name => modules[name] || {},
    localStorage: { getItem: () => null }, window: { location: {} },
    fetch: async (url, options) => {
      const path = new URL(url, 'http://local.invalid').pathname;
      calls.push(path);
      const fixtures = {
        '/auth/me': { success: true, user: { tgId: 11 } },
        '/auth/is_master/11': { isMaster: master },
        '/characters/list': [{ ownerId: '11', charId: '1', ownerDisplayName: 'Test' }]
      };
      if (path === '/auth/me') assert.equal(options.credentials, 'include');
      return { ok: true, json: async () => fixtures[path] || [] };
    }
  };
  vm.runInNewContext(outputText, context);
  context.exports.default();
  effects.forEach(fn => fn());
  return { calls, refresh, location: context.window.location };
}

test('one session per mount and per refresh with an empty lobby', async () => {
  const { calls, refresh } = mount();
  await new Promise(setImmediate);
  const initial = calls.splice(0);
  await refresh();
  console.log({ initial, refresh: calls });
  for (const batch of [initial, calls]) {
    for (const path of ['/auth/me', '/notes/11', '/note_tags/11', '/characters/list']) {
      assert.equal(batch.filter(p => p === path).length, 1, path);
    }
    assert.ok(!batch.some(p => p.endsWith('/displayName')));
  }
  assert.ok(initial.includes('/auth/is_master/11'));
});

test('failed role check redirects before loading room records', async () => {
  const { calls, location } = mount(false);
  await new Promise(setImmediate);
  assert.equal(location.href, '/profile');
  assert.ok(!calls.some(p => /^\/(notes|note_tags|characters)\//.test(p)));
});
