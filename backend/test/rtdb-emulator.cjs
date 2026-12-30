// Explicit opt-in only. Start a private emulator for each run.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { once } = require('node:events')
const net = require('node:net')
const jwt = require('jsonwebtoken')
const express = require('express')
const { setTimeout: wait } = require('node:timers/promises')

test('two HTTP sessions on isolated RTDB', {timeout: 45000}, async t => {
  const probe = net.createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  probe.close()
  const host = '127.0.0.1:' + port
  const child = require('node:child_process').spawn(process.argv[3] || 'java',
    ['-jar', process.argv[2], '--host', '127.0.0.1', '--port', String(port)],
    {windowsHide:true, cwd:require('node:os').tmpdir(), stdio:'inherit'})
  t.after(() => child.kill())
  const projectId = 'demo-lumo-' + randomUUID().slice(0,8)
  const url = 'http://' + host + '/.json?ns=' + projectId
  for (let i=0; i<60; i++) {
    assert.equal(child.exitCode, null)
    if (await fetch(url).catch(()=>null)) break
    await wait(300)
  }
  assert.equal(child.exitCode, null)
  Object.assign(process.env, {FIREBASE_DATABASE_EMULATOR_HOST:host,
    JWT_SECRET:randomUUID(), MASTERS:'[22]', ADMINS:'[]', NO_PROXY:'localhost,127.0.0.1'})
  const admin = require('firebase-admin')
  const instance = admin.initializeApp({projectId, databaseURL:'http://' + host + '?ns=' + projectId,
    credential:{getAccessToken:async()=>({access_token:'owner',expires_in:3600})}})
  t.after(()=>instance.delete())
  const app = express()
  app.use(require('cookie-parser')())
  app.use('/characters', require('../characters'))
  const server = app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base = 'http://127.0.0.1:' + server.address().port + '/characters/user/11'
  function session(tgId) {
    const Cookie = 'session=' + jwt.sign({tgId},process.env.JWT_SECRET,{expiresIn:'1h'})
    return async (method, path, body, expected=200) => {
      const res = await fetch(base+path,{method,headers:{Cookie,'Content-Type':'application/json'},
        body:JSON.stringify(body),signal:AbortSignal.timeout(7000)})
      const data = await res.json()
      assert.equal(res.status,expected,JSON.stringify(data))
      return data
    }
  }
  const player = session(11), master = session(22)
  const pair = await Promise.all(['A','B'].map(name=>player('POST','',{name,hp:9})))
  assert.notEqual(pair[0].id,pair[1].id)
  const path = '/'+pair[0].id
  const [old,view] = await Promise.all([player('GET',path),master('GET',path)])
  assert.ok(old._revision)
  assert.equal(old._revision,view._revision)
  await master('PUT',path,{hp:4,_revision:view._revision})
  await player('PUT',path,{hp:9,story:'draft',_revision:old._revision},409)
  const fresh = await player('GET',path)
  assert.equal(fresh.hp,4)
  await player('PUT',path,{story:'draft',_revision:fresh._revision})
  const saved = await player('GET',path)
  assert.equal(saved.hp,4)
  assert.equal(saved.story,'draft')
  await player('DELETE',path,{_revision:saved._revision})
  await master('PUT',path,{hp:3,_revision:saved._revision},404)
  await player('GET',path,undefined,404)
})
