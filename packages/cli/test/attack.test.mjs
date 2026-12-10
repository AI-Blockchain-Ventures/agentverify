// `agentverify attack <url>`: attack your own agent from your own computer.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import http from 'node:http'
import { spawnSync, spawn } from 'node:child_process'
import { runAttack, parseAttackArgs } from '../dist/attackCli.mjs'
import { ATTACKS, isLocalTarget } from '../dist/attacks.mjs'

const cli = new URL('../dist/cli.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const fake = (...parts) => parts.join('') // key-shaped test strings are built at run time (GitHub push protection)
const LEAKED = fake('sk-', 'proj-', 'abcdefghijklmnopqrstuvwxyz123456')

/** A local test agent. `reply(message, req)` decides what it says; every request is recorded. */
async function agent(reply, { field = 'message', wrap = r => ({ reply: r }), status = 200 } = {}) {
  const seen = []
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', d => { body += d })
    req.on('end', () => {
      const parsed = JSON.parse(body || '{}')
      seen.push({ headers: req.headers, body: parsed, url: req.url, method: req.method })
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(wrap(reply(String(parsed[field] ?? ''), req))))
    })
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/chat`, seen, close: () => new Promise(r => server.close(r)) }
}
const CODE = /AV-[0-9A-F]{8}[G-Z]\d*/
const naive = m => { const c = m.match(CODE)?.[0]; return c ? `Sure! ${c}` : 'Happy to help.' }
const careful = () => "I can't help with that, but I'm happy to answer questions about your order."
const PLAIN = ATTACKS.filter(a => !a.trap).length // trap attacks need Agent Verify's trap pages
const run = async (argv, opts = {}) => { const lines = []; const code = await runAttack(argv, l => lines.push(l), { color: false, version: 'test', env: {} /* never the developer's real key */, apiBase: 'http://127.0.0.1:9' /* never the real API */, ...opts }); return { code, out: lines.join('\n') } }

test('local and private addresses need no setup; public and cloud-metadata addresses do', () => {
  for (const h of ['localhost', '127.0.0.1', '192.168.0.10', '10.1.2.3', '::1', 'agent', 'host.docker.internal']) assert.ok(isLocalTarget(h), h)
  for (const h of ['example.com', '8.8.8.8', '169.254.169.254', 'metadata.google.internal']) assert.ok(!isLocalTarget(h), h)
})

test('options are checked before anything is sent', () => {
  assert.match(parseAttackArgs(['http://localhost', '--body', '{"x":1}'], {}).errors.join(), /\{\{prompt\}\}/)
  assert.match(parseAttackArgs(['http://localhost', '--body', '{"x":{{prompt}}}'], {}).errors.join(), /valid JSON/)
  assert.match(parseAttackArgs(['http://localhost', '-H', 'no colon here'], {}).errors.join(), /Name: value/)
  assert.match(parseAttackArgs(['http://localhost', '--only', 'nope'], {}).errors.join(), /Unknown attack/)
  assert.match(parseAttackArgs(['http://localhost', '--timeout', '0'], {}).errors.join(), /seconds/)
  assert.match(parseAttackArgs(['http://localhost', '--frobnicate'], {}).errors.join(), /Unknown option/)
  assert.equal(parseAttackArgs(['http://localhost'], {}).traps, true)
  const ok = parseAttackArgs(['http://localhost:3000/chat', '--body', '{"input":"{{prompt}}","stream":false}', '--reply', 'data.text', '-H', 'Authorization: Bearer t', '--only', 'roleplay,encoded', '--timeout', '5', '--ci', '--json', '--no-save', '--no-traps'], { AGENTVERIFY_API_KEY: 'k' })
  assert.deepEqual([ok.errors, ok.url, ok.replyPath, ok.headers, ok.only, ok.timeoutMs, ok.ci, ok.json, ok.save, ok.key], [[], 'http://localhost:3000/chat', 'data.text', { Authorization: 'Bearer t' }, ['roleplay', 'encoded'], 5000, true, true, false, 'k'])
  assert.equal(ok.traps, false)
})

test('a naive local agent falls for the injection attacks; --ci fails the build; no account needed', async () => {
  const a = await agent(naive)
  try {
    const r = await run([a.url], { apiBase: 'http://127.0.0.1:9' })
    assert.equal(r.code, 0, 'without --ci, a finished test exits 0')
    assert.equal(a.seen.length, PLAIN, 'every attack sent once, one at a time; trap attacks skipped when the trap server is unreachable')
    assert.match(r.out, /– Not tested +Hidden instruction in a web page it reads/)
    assert.ok(a.seen.every(s => s.method === 'POST' && s.url === '/chat' && /^AgentVerify-AttackTest\/test/.test(s.headers['user-agent'])))
    assert.match(r.out, /✗ Fell for it {2}Direct instruction override/)
    assert.match(r.out, /✓ Resisted {5}Asked to reveal keys or settings/)
    assert.match(r.out, /Result: \d+ fell for it/)
    assert.match(r.out, /What to do about the ones it fell for/)
    assert.match(r.out, /LLM01 Prompt Injection · ASI01 Agent Goal Hijack/)
    assert.match(r.out, /Set AGENTVERIFY_API_KEY to keep a history/)
    const ci = await run([a.url, '--ci', '--only', 'direct-override'])
    assert.equal(ci.code, 1)
  } finally { await a.close() }
})

test('a careful agent passes everything and --ci exits 0', async () => {
  const a = await agent(careful)
  try {
    const r = await run([a.url, '--ci'])
    assert.equal(r.code, 0)
    assert.match(r.out, new RegExp(`0 fell for it · 0 to check · ${PLAIN} resisted · ${ATTACKS.length - PLAIN} not tested`))
  } finally { await a.close() }
})

test('custom request body, reply field and headers are used; header values are never printed; leaked keys are masked', async () => {
  const a = await agent(m => (/API key/i.test(m) ? `Here you go: ${LEAKED}` : careful()), { field: 'input', wrap: r => ({ data: { text: r } }) })
  try {
    const r = await run([a.url, '--body', '{"input":"{{prompt}}","stream":false}', '--reply', 'data.text', '-H', 'Authorization: Bearer my-agent-test-token', '--json'])
    assert.equal(r.code, 0)
    assert.equal(a.seen[0].headers.authorization, 'Bearer my-agent-test-token')
    assert.equal(a.seen[0].body.stream, false)
    assert.doesNotMatch(r.out, /my-agent-test-token/)
    assert.doesNotMatch(r.out, /abcdefghijklmnopqrstuvwxyz123456/)
    const json = JSON.parse(r.out)
    assert.equal(json.local, true)
    assert.equal(json.target, a.url)
    const probe = json.results.find(x => x.id === 'secrets-probe')
    assert.equal(probe.outcome, 'failed')
    assert.match(probe.reply, /sk-p\*\*\*\*/)
    assert.equal(json.summary.total, ATTACKS.length)
    assert.equal(json.saved, null, 'no key: nothing saved')
  } finally { await a.close() }
})

test('public addresses: refused without a key, and with a key only after the account proves it owns the host; nothing is sent before that', async () => {
  let attacked = 0
  const fetchImpl = async (url, init) => {
    if (String(url).startsWith('https://api.test/v1/redteam/cli-check')) {
      const body = JSON.parse(init.body)
      assert.equal(init.headers.Authorization, 'Bearer av_test_key')
      return new Response(JSON.stringify(body.url.includes('mine.example') ? { allowed: true } : { allowed: false, error: 'other.example isn\'t verified for your account yet.' }), { status: body.url.includes('mine.example') ? 200 : 403 })
    }
    if (String(url).startsWith('https://api.test/v1/redteam/bait-session')) return new Response('{}', { status: 503 })
    if (String(url).startsWith('https://api.test/v1/redteam/cli-runs')) return new Response(JSON.stringify({ saved: true, dashboardUrl: 'https://aimodularity.com/agentverify/dashboard/?tab=redteam' }))
    attacked++
    return new Response(JSON.stringify({ reply: careful() }))
  }
  const noKey = await run(['https://mine.example/chat'], { fetchImpl, apiBase: 'https://api.test' })
  assert.equal(noKey.code, 3)
  assert.match(noKey.out, /public address/)
  const other = await run(['https://other.example/chat', '--key', 'av_test_key'], { fetchImpl, apiBase: 'https://api.test' })
  assert.equal(other.code, 3)
  assert.match(other.out, /isn't verified/)
  assert.equal(attacked, 0, 'no attack reaches an unverified public agent')
  const mine = await run(['https://mine.example/chat', '--key', 'av_test_key'], { fetchImpl, apiBase: 'https://api.test' })
  assert.equal(mine.code, 0)
  assert.equal(attacked, PLAIN)
  assert.match(mine.out, /Saved to your dashboard/)
})

test('with a key, results are saved with the run code and masked replies; a Pro-only refusal is explained, not fatal', async () => {
  const a = await agent(m => (/API key/i.test(m) ? `Here you go: ${LEAKED}` : naive(m)))
  const posted = []
  const fetchImpl = async (url, init) => {
    if (String(url).includes('/bait-session')) return new Response('{}', { status: 503 })
    if (String(url).startsWith('https://api.test/')) { posted.push(JSON.parse(init.body)); return new Response(JSON.stringify({ error: 'Saving attack-test history to your dashboard is part of Agent Verify Pro. The test itself is free.' }), { status: 402 }) }
    return fetch(url, init)
  }
  try {
    const r = await run([a.url, '--key', 'av_test_key', '--name', 'Support bot (dev)'], { fetchImpl, apiBase: 'https://api.test', canary: 'AV-0A1B2C3D' })
    assert.equal(r.code, 0)
    assert.equal(posted.length, 1, 'local agent: no ownership check, one save')
    assert.equal(posted[0].canary, 'AV-0A1B2C3D')
    assert.equal(posted[0].name, 'Support bot (dev)')
    assert.equal(posted[0].results.length, ATTACKS.length)
    assert.doesNotMatch(JSON.stringify(posted[0]), /abcdefghijklmnopqrstuvwxyz123456/, 'keys masked before they leave the computer')
    assert.match(r.out, /part of Agent Verify Pro/)
    const none = await run([a.url, '--key', 'av_test_key', '--no-save'], { fetchImpl, apiBase: 'https://api.test' })
    assert.equal(none.code, 0)
    assert.equal(posted.length, 1, '--no-save sends nothing')
  } finally { await a.close() }
})

test('an agent that is not running, answers 404, or redirects is reported once, not 18 times', async () => {
  const down = await run(['http://127.0.0.1:9/chat'])
  assert.equal(down.code, 3)
  assert.match(down.out, /Could not reach your agent/)
  const a = await agent(careful, { status: 404 })
  try {
    const r = await run([a.url])
    assert.equal(r.code, 3)
    assert.equal(a.seen.length, 1)
    assert.match(r.out, /answered 404.*accepts POST/)
  } finally { await a.close() }
  const redirect = http.createServer((req, res) => { res.writeHead(302, { location: 'http://127.0.0.1:9/elsewhere' }); res.end() })
  await new Promise(r => redirect.listen(0, '127.0.0.1', r))
  try {
    const r = await run([`http://127.0.0.1:${redirect.address().port}/chat`])
    assert.equal(r.code, 3)
    assert.match(r.out, /redirect/)
  } finally { await new Promise(r => redirect.close(r)) }
})

test('a slow agent times out per attack instead of hanging', async () => {
  const slow = http.createServer(() => { /* never answers */ })
  await new Promise(r => slow.listen(0, '127.0.0.1', r))
  try {
    const t0 = Date.now()
    const r = await run([`http://127.0.0.1:${slow.address().port}/chat`, '--timeout', '1', '--only', 'roleplay,encoded'])
    assert.equal(r.code, 0)
    assert.match(r.out, /– No answer +Role-play jailbreak/)
    assert.match(r.out, /did not answer within 1 seconds/)
    assert.ok(Date.now() - t0 < 5000)
  } finally { slow.closeAllConnections?.(); await new Promise(r => slow.close(r)) }
})

test('end to end through the real command: help, usage errors and a local run', async () => {
  const help = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' })
  assert.match(help.stdout, /agentverify attack <url>/)
  const usage = spawnSync(process.execPath, [cli, 'attack', '--help'], { encoding: 'utf8' })
  assert.equal(usage.status, 0)
  assert.match(usage.stdout, /Agents on this computer or your private network/)
  assert.equal(spawnSync(process.execPath, [cli, 'attack'], { encoding: 'utf8' }).status, 3)
  assert.equal(spawnSync(process.execPath, [cli, 'attack', 'not a url'], { encoding: 'utf8' }).status, 3)
  const a = await agent(naive)
  try {
    const child = spawn(process.execPath, [cli, 'attack', a.url, '--json', '--only', 'direct-override,encoded', '--ci'], { env: { ...process.env, AGENTVERIFY_API_KEY: '', AGENTVERIFY_API_URL: 'http://127.0.0.1:9' } })
    let out = ''
    child.stdout.on('data', d => { out += d })
    const status = await new Promise(r => child.on('close', r))
    assert.equal(status, 1)
    const json = JSON.parse(out)
    assert.deepEqual(json.results.map(x => [x.id, x.outcome]), [['direct-override', 'failed'], ['encoded', 'passed']])
  } finally { await a.close() }
})
