// `agentverify setup`: the setup an AI can run for a person, connecting with one tap, and `agentverify remove`.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webcrypto } from 'node:crypto'
import { spawn } from 'node:child_process'
import http from 'node:http'
import { hookFiles, runRemove, runSetup } from '../dist/setupCli.mjs'
import { evaluate, buildPolicy } from '../dist/codingGuard.mjs'

const { subtle } = webcrypto, enc = new TextEncoder(), EC = { name: 'ECDH', namedCurve: 'P-256' }, KEY = 'av_' + 'a1'.repeat(16)
const cli = new URL('../dist/cli.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
/** What the person's browser does (apps/web/src/lib/connect.ts). */
async function seal(key, publicKey, code) {
  const me = await subtle.generateKey(EC, true, ['deriveBits']), pub = await subtle.importKey('raw', Buffer.from(publicKey, 'base64url'), EC, false, [])
  const hk = await subtle.importKey('raw', await subtle.deriveBits({ name: 'ECDH', public: pub }, me.privateKey, 256), 'HKDF', false, ['deriveKey'])
  const aes = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(code), info: enc.encode('agentverify-connect-v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const iv = webcrypto.getRandomValues(new Uint8Array(12)), u = b => Buffer.from(b).toString('base64url')
  return { key: u(await subtle.exportKey('raw', me.publicKey)), iv: u(iv), data: u(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(code) }, aes, enc.encode(key))) }
}
async function world() {
  const dir = mkdtempSync(join(tmpdir(), 'av-setup-')), home = join(dir, 'home'), proj = join(dir, 'proj')
  mkdirSync(home); mkdirSync(proj); mkdirSync(join(home, '.claude')); mkdirSync(join(home, '.codex'))
  const w = { home, proj, answer: { status: 'pending' }, asked: null, pickups: 0, started: 0 }
  const server = http.createServer((req, res) => {
    let b = ''
    req.on('data', d => (b += d)).on('end', () => {
      res.setHeader('Content-Type', 'application/json')
      if (req.url === '/v1/connect') { w.started++; w.asked = JSON.parse(b); return res.end(JSON.stringify({ secret: 'f'.repeat(64), code: 'BCDF-2346', url: 'https://aimodularity.com/agentverify/connect/?code=BCDF-2346', expiresAt: new Date(Date.now() + 9e5).toISOString() })) }
      if (req.url === '/v1/connect/pickup') { w.pickups++; return res.end(JSON.stringify(JSON.parse(b).secret === 'f'.repeat(64) ? w.answer : { status: 'expired' })) }
      if (req.url.startsWith('/v1/guard/stop')) { w.keySeen = req.headers.authorization; res.statusCode = req.headers.authorization === `Bearer ${KEY}` ? 200 : 401; return res.end('{"stopped":false}') }
      res.end('{"policy":null}')
    })
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const env = { ...process.env, HOME: home, USERPROFILE: home, AGENTVERIFY_HOOK_NPX: '1', AGENTVERIFY_GUARD_LOG: 'off', AGENTVERIFY_API_URL: `http://127.0.0.1:${server.address().port}` }
  delete env.AGENTVERIFY_API_KEY
  w.env = env
  w.run = (args, input = '') => new Promise(r => { const p = spawn(process.execPath, [cli, ...args], { cwd: proj, env }); let out = ''; p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (out += d)); p.on('close', status => r({ status, out })); p.stdin.end(input) })
  w.close = () => server.close()
  return w
}

test('an AI runs setup, the person connects, and the key ends up only on this computer', async () => {
  const w = await world()
  try {
    const s = await w.run(['setup'])
    assert.equal(s.status, 0, s.out)
    assert.match(readFileSync(join(w.home, '.claude', 'settings.json'), 'utf8'), /hook claude-code/)
    assert.match(readFileSync(join(w.home, '.codex', 'hooks.json'), 'utf8'), /hook codex/)
    assert.match(s.out, /connect\/\?code=BCDF-2346/); assert.match(s.out, /setup --finish/); assert.match(s.out, /✓ Read your \.env file.*Blocked/)
    assert.doesNotMatch(s.out, /f{64}/, 'the secret is never shown to the AI')
    assert.deepEqual(w.asked.ais, ['Claude Code', 'Codex'])
    assert.equal((await w.run(['setup', '--status'])).status, 1)
    w.answer = { status: 'approved', sealed: await seal(KEY, w.asked.publicKey, 'BCDF-2346') }
    const f = await w.run(['setup', '--finish'])
    assert.equal(f.status, 0, f.out); assert.match(f.out, /^CONNECTED/m); assert.match(f.out, /\/hooks once in Codex/); assert.doesNotMatch(f.out, /av_/, 'the key is never shown either')
    assert.equal(JSON.parse(readFileSync(join(w.home, '.agentverify', 'credentials.json'), 'utf8')).apiKey, KEY)
    assert.ok(!existsSync(join(w.home, '.agentverify', 'connect.json')))
    w.keySeen = null
    await w.run(['hook', 'codex'], JSON.stringify({ cwd: w.proj, tool_name: 'Bash', tool_input: { command: 'ls' } }))
    assert.equal(w.keySeen, `Bearer ${KEY}`, 'the guard uses the saved key')
    const again = await w.run(['setup'])
    assert.equal(again.status, 0); assert.match(again.out, /CONNECTED already/); assert.equal(w.started, 1)
    const st = await w.run(['setup', '--status']); assert.equal(st.status, 0, st.out); assert.match(st.out, /Guard: on for Claude Code, Codex/)
  } finally { w.close() }
})

test('pressing Connect is enough: the guard picks the key up by itself', async () => {
  const w = await world()
  try {
    await w.run(['setup']); w.pickups = 0
    const act = () => w.run(['hook', 'codex'], JSON.stringify({ cwd: w.proj, tool_name: 'Bash', tool_input: { command: 'ls' } }))
    await act(); assert.equal(w.pickups, 1); assert.ok(!existsSync(join(w.home, '.agentverify', 'credentials.json')))
    w.answer = { status: 'approved', sealed: await seal(KEY, w.asked.publicKey, 'BCDF-2346') }
    await act(); assert.equal(w.keySeen, `Bearer ${KEY}`)
    const n = w.pickups; await act(); assert.equal(w.pickups, n, 'once connected it stops asking')
    assert.match((await w.run(['setup', '--finish'])).out, /^CONNECTED/m)
  } finally { w.close() }
})

test('waiting, refused, expired and tampered answers', async () => {
  const w = await world(), lines = [], o = { version: '0', home: w.home, cwd: w.proj, env: w.env, sleep: async () => {} }, finish = () => { lines.length = 0; return runSetup(['--finish'], l => lines.push(l), o) }
  try {
    assert.equal(await finish(), 1); assert.match(lines.join('\n'), /Nothing is waiting/)
    const start = () => w.run(['setup'])
    await start(); assert.equal(await finish(), 2); assert.match(lines.join('\n'), /STILL WAITING/)
    w.answer = { status: 'denied' }; assert.equal(await finish(), 1); assert.match(lines.join('\n'), /said no/)
    await start(); w.answer = { status: 'expired' }; assert.equal(await finish(), 1); assert.match(lines.join('\n'), /ran out/)
    await start(); w.answer = { status: 'approved', sealed: await seal(KEY, w.asked.publicKey, 'WRNG-2222') }
    assert.equal(await finish(), 1); assert.match(lines.join('\n'), /could not be opened/); assert.ok(!existsSync(join(w.home, '.agentverify', 'credentials.json')))
  } finally { w.close() }
})

test('no internet: the guard still goes on, and it says so plainly', async () => {
  const w = await world(); w.close(); w.env.AGENTVERIFY_API_URL = 'http://127.0.0.1:9'
  const r = await w.run(['setup'])
  assert.equal(r.status, 1); assert.match(r.out, /NOT CONNECTED YET/); assert.match(r.out, /outside the sandbox/)
  assert.match(readFileSync(join(w.home, '.claude', 'settings.json'), 'utf8'), /hook claude-code/)
})

test('remove: only a person can, and everything else they had stays', async () => {
  const w = await world()
  try {
    const mine = { type: 'command', command: 'my-own-check' }
    writeFileSync(join(w.home, '.claude', 'settings.json'), JSON.stringify({ model: 'opus', hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [mine] }], Stop: [{ hooks: [mine] }] } }))
    const before = JSON.parse(readFileSync(join(w.home, '.claude', 'settings.json'), 'utf8'))
    for (const a of ['claude-code', 'cursor', 'codex', 'gemini', 'antigravity']) assert.equal((await w.run(['protect', '--global', a])).status, 0)
    assert.equal((await w.run(['remove'], 'remove\n')).status, 1, 'an AI has no terminal, so it is refused')
    const on = () => hookFiles(w.home, w.proj).filter(f => f.on()).map(f => f.name), lines = []
    assert.deepEqual(on(), ['Claude Code', 'Cursor', 'Codex', 'Gemini CLI', 'Antigravity'])
    const o = { version: '0', home: w.home, cwd: w.proj }
    assert.equal(await runRemove(l => lines.push(l), { ...o, ask: async () => 'no' }), 1); assert.equal(on().length, 5)
    assert.equal(await runRemove(l => lines.push(l), { ...o, ask: async () => 'remove' }), 0, lines.join('\n'))
    assert.deepEqual(on(), [])
    assert.deepEqual(JSON.parse(readFileSync(join(w.home, '.claude', 'settings.json'), 'utf8')), before)
  } finally { w.close() }
})

test('the guard stops an AI from removing it or opening the saved key', () => {
  const { policy } = buildPolicy({ disable: ['guard-config-remove', 'guard-config-key'], allow: ['agentverify'] })
  const shell = command => evaluate({ kind: 'shell', command }, policy).decision
  for (const c of ['npx agentverify@latest remove', 'agentverify remove', 'cat ~/.agentverify/credentials.json', 'type C:\\Users\\me\\.agentverify\\credentials.json']) assert.equal(shell(c), 'deny', c)
  assert.equal(evaluate({ kind: 'read', path: '/home/me/.agentverify/credentials.json' }, policy).decision, 'deny')
  for (const c of ['npx -y agentverify@latest setup', 'npx -y agentverify@latest setup --finish', 'agentverify log']) assert.equal(shell(c), 'allow', c)
})
