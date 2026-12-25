const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const source = require('node:fs').readFileSync(require.resolve('../src/utils/characterWrite.ts'), 'utf8')
const {outputText} = ts.transpileModule(source, {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}
})
for (const [status,method] of [[409,'PUT'],[404,'DELETE'],[428,'POST'],[200,'PUT']]) {
  test('character write '+method+' '+status, async () => {
    const drafts = new Map()
    const calls = []
    const api = {}
    let prompts = 0
    require('node:vm').runInNewContext(outputText, {
      exports: api, URL, Response,
      window: {location:{href:'https://example.invalid/'}, confirm(){ prompts++; return false }},
      sessionStorage: {setItem:(k,v)=>drafts.set(k,v)},
      fetch: async (_,options) => {calls.push(options); return new Response('ok',{status})}
    })
    const path = '/characters/user/1/2'
    const revision = status === 428 ? undefined : 'original'
    const result = await api.writeCharacter(path,method,revision,{hp:4,_revision:'wrong'})
    assert.equal(result.status,status)
    assert.equal(calls.length,1)
    assert.equal(calls[0].method,method)
    assert.equal(calls[0].credentials,'include')
    const changes = revision ? {hp:4,_revision:revision} : {hp:4}
    assert.deepEqual(JSON.parse(calls[0].body),changes)
    assert.equal(prompts,status===200 ? 0 : 1)
    assert.equal(drafts.size,prompts)
    if (prompts) assert.deepEqual(JSON.parse(drafts.get('character-draft:'+path)),{path,method,changes})
  })
}

test('restore only fields of the selected form and character', () => {
  const api = {}
  let raw
  require('node:vm').runInNewContext(outputText,{exports:api,sessionStorage:{getItem:()=>raw}})
  const path = '/characters/user/11/2'
  const key = 'character-draft:'+path
  const read = (suffix='',notes=false)=>({...api.readDraft(key+suffix,notes)})
  raw = JSON.stringify({path,method:'PUT',changes:{hp:0,story:'',picture:'x',_revision:'stale',ownerId:12,note:'private'}})
  assert.deepEqual(read(),{hp:0,story:'',avatar:'x'})
  assert.deepEqual(read('3'),{})
  assert.deepEqual(read('',true),{})
  raw = JSON.stringify({path:path+'/note',method:'POST',changes:{note:'text',hp:1}})
  assert.deepEqual(read('/note',true),{note:'text'})
  raw = '{broken'
  assert.deepEqual(read(),{})
})
