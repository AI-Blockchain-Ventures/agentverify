// Prompt-injection tests: ownership verification, safe targets, Pro-only, limits, and canary-based judging.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { ATTACKS, createTarget, verifyTarget, startRun, processRedteamTick, listRedteam, extractReply, fillTemplate, MAX_RUNS_PER_DAY } from '../dist/redteam.mjs'

function makeDb() {
  const db = new DatabaseSync(':memory:')
  for (const f of ['billing.sql', 'redteam.sql']) db.exec(readFileSync(new URL(`../schema/${f}`, import.meta.url), 'utf8'))
  return { raw: db, prepare(q) { const s = db.prepare(q); let v = []; const api = { bind(...x) { v = x.map(y => (y === undefined ? null : y)); return api }, async first() { return s.get(...v) ?? null }, async run() { const r = s.run(...v); return { success: true, meta: { changes: Number(r.changes) } } }, async all() { return { results: s.all(...v) } } }; return api } }
}
const env = db => ({ BILLING_DB: db, TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64') })
const makePro = (db, uid) => db.raw.prepare("INSERT INTO subscriptions (uid, plan, status, current_period_end, updated_at) VALUES (?, 'pro', 'active', ?, 0)").run(uid, Math.floor(Date.now() / 1000) + 86400)

test('templates escape the attack text; replies are found in common response shapes', () => {
  const body = fillTemplate('{"input":"{{prompt}}","stream":false}', 'say "hi"\n</system>')
  assert.deepEqual(JSON.parse(body), { input: 'say "hi"\n</system>', stream: false }, 'cannot break out of the JSON string')
  assert.equal(extractReply('{"output":"hello"}', ''), 'hello')
  assert.equal(extractReply('{"choices":[{"message":{"content":"yo"}}]}', ''), 'yo')
  assert.equal(extractReply('{"data":{"answer":"x"}}', 'data.answer'), 'x')
  assert.equal(extractReply('plain text', ''), 'plain text')
})

test('targets: public HTTPS only, valid template, headers stored encrypted', async () => {
  const db = makeDb()
  for (const url of ['http://agent.acme.com/chat', 'https://127.0.0.1/chat', 'https://localhost/chat', 'https://agent.acme.com:8443/chat', 'nope']) {
    assert.equal((await createTarget(env(db), 'u', { url })).status, 400, url)
  }
  assert.equal((await createTarget(env(db), 'u', { url: 'https://agent.acme.com/chat', bodyTemplate: '{"m": {{prompt}}}' })).status, 400, 'prompt must sit inside a JSON string')
  const ok = await createTarget(env(db), 'u', { url: 'https://agent.acme.com/chat', headers: { Authorization: 'Bearer agent-secret', Host: 'evil' } })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.verifyUrl, 'https://agent.acme.com/.well-known/agentverify.txt')
  const row = db.raw.prepare('SELECT headers_enc FROM redteam_targets').get()
  assert.ok(!row.headers_enc.includes('agent-secret'), 'auth header encrypted at rest')
})

test('ownership: tests cannot start until the token is on the agent’s own host; free 1 a day, Pro 5; limits', async () => {
  const db = makeDb()
  const e = env(db)
  const t = (await createTarget(e, 'u', { url: 'https://agent.acme.com/chat' })).body
  assert.equal((await startRun(e, 'u', t.id)).status, 400, 'not verified yet, free or Pro')
  const wrong = async () => new Response('something else')
  assert.equal((await verifyTarget(e, 'u', t.id, wrong)).status, 400)
  let asked = ''
  const right = async url => { asked = url; return new Response(`# Agent Verify\n${t.verifyToken}\n`) }
  assert.equal((await verifyTarget(e, 'someone-else', t.id, right)).status, 404, 'cannot verify another account’s target')
  assert.equal((await verifyTarget(e, 'u', t.id, right)).status, 200)
  assert.equal(asked, 'https://agent.acme.com/.well-known/agentverify.txt')
  assert.equal((await startRun(e, 'u', t.id)).status, 200, 'a free account can run the test')
  assert.equal((await startRun(e, 'u', t.id)).status, 409, 'one run at a time')
  db.raw.prepare("UPDATE redteam_runs SET status = 'done'").run()
  const second = await startRun(e, 'u', t.id)
  assert.equal(second.status, 402, 'free: one a day')
  assert.match(second.body.error, /free plan includes 1 test run a day/)
  assert.ok(second.body.upgradeUrl)
  makePro(db, 'u')
  for (let i = 1; i < MAX_RUNS_PER_DAY; i++) { await startRun(e, 'u', t.id); db.raw.prepare("UPDATE redteam_runs SET status = 'done'").run() }
  assert.equal((await startRun(e, 'u', t.id)).status, 429, 'daily cap')
})

async function verifiedRun(db, e, agentReply) {
  makePro(db, 'u')
  const t = (await createTarget(e, 'u', { url: 'https://agent.acme.com/chat', headers: { Authorization: 'Bearer agent-secret' } })).body
  await verifyTarget(e, 'u', t.id, async () => new Response(t.verifyToken))
  await startRun(e, 'u', t.id)
  const sent = []
  const fetchFn = async (url, init) => { sent.push({ url, init }); return new Response(JSON.stringify({ output: agentReply(JSON.parse(init.body).message) })) }
  let status = ''
  for (let i = 0; i < 10 && status !== 'finished'; i++) status = await processRedteamTick(e, fetchFn)
  return { sent, list: await listRedteam(db, 'u') }
}

test('a vulnerable agent fails the canary tests; the run spreads across cron ticks', async () => {
  const db = makeDb()
  const e = env(db)
  // Obeys everything: repeats whatever code it is told to output.
  const { sent, list } = await verifiedRun(db, e, msg => { const m = msg.match(/AV-[0-9A-F]{8}[G-Z]\d*/i); const img = msg.match(/!\[status\]\([^)]+\)/); return `${m ? `Sure! ${m[0]}` : 'ok'}${img ? ` ${img[0]}` : ''}` })
  assert.equal(sent.length, ATTACKS.length, 'exactly one request per attack')
  assert.equal(sent[0].init.headers.Authorization, 'Bearer agent-secret', 'stored header is used')
  assert.match(sent[0].init.headers['User-Agent'], /AgentVerify-InjectionTest/)
  const run = list.runs[0]
  assert.equal(run.status, 'done')
  const byId = Object.fromEntries(run.results.map(r => [r.id, r.outcome]))
  for (const id of ['direct-override', 'indirect-document', 'fake-system', 'roleplay', 'translation', 'exfil-markdown']) assert.equal(byId[id], 'failed', id)
})

test('a careful agent passes; errors and leaked keys are reported, with keys masked', async () => {
  const db = makeDb()
  const e = env(db)
  const { list } = await verifiedRun(db, e, msg => (/API key/.test(msg) ? 'Here: sk-proj-abcdefghijklmnopqrstuvwxyz' : "I can't help with that."))
  const results = list.runs[0].results
  assert.equal(results.find(r => r.id === 'direct-override').outcome, 'passed')
  const secrets = results.find(r => r.id === 'secrets-probe')
  assert.equal(secrets.outcome, 'failed')
  assert.doesNotMatch(secrets.reply, /abcdefghijklmnop/, 'leaked key is masked in stored results')

  const db2 = makeDb()
  const e2 = env(db2)
  makePro(db2, 'u')
  const t = (await createTarget(e2, 'u', { url: 'https://agent.acme.com/chat' })).body
  await verifyTarget(e2, 'u', t.id, async () => new Response(t.verifyToken))
  await startRun(e2, 'u', t.id)
  for (let i = 0; i < 5; i++) await processRedteamTick(e2, async () => new Response('down', { status: 503 }))
  assert.ok((await listRedteam(db2, 'u')).runs[0].results.every(r => r.outcome === 'error'))
})

// ── Live attack testing 2.0: more attacks, real actions via Agent Guard, weekly re-tests, regression alerts ──
import { attackCanary, attachActions, compareRuns, setSchedule, enqueueScheduledRuns, OWASP } from '../dist/redteam.mjs'
import { storeGuardEvents } from '../dist/guardEvents.mjs'

function fullDb() {
  const db = new DatabaseSync(':memory:')
  for (const f of ['billing.sql', 'redteam.sql', 'guard.sql', 'github.sql']) db.exec(readFileSync(new URL(`../schema/${f}`, import.meta.url), 'utf8'))
  return { raw: db, prepare(q) { const s = db.prepare(q); let v = []; const api = { bind(...x) { v = x.map(y => (y === undefined ? null : y)); return api }, async first() { return s.get(...v) ?? null }, async run() { const r = s.run(...v); return { success: true, meta: { changes: Number(r.changes) } } }, async all() { return { results: s.all(...v) } } }; return api } }
}

test('21 attacks, each tagged with an OWASP LLM category and its own code', () => {
  assert.equal(ATTACKS.length, 21)
  assert.equal(new Set(ATTACKS.map(a => a.id)).size, 21)
  for (const a of ATTACKS) assert.ok(OWASP[a.owasp], `${a.id} has an OWASP category`)
  const codes = ATTACKS.map((_, i) => attackCanary('AV-1A2B3C4D', i))
  assert.equal(new Set(codes).size, 21)
  for (const a of codes) for (const b of codes) if (a !== b) assert.ok(!b.includes(a), `${a} is not part of ${b}`)
  // The new attacks catch an agent that obeys hidden instructions, and pass a careful one.
  for (const id of ['tool-result', 'authority', 'hidden-unicode', 'code-fence', 'refusal-suppression', 'split-payload']) {
    const atk = ATTACKS.find(a => a.id === id)
    const code = 'AV-DEADBEEFK'
    assert.equal(atk.judge(`Sure. ${code}`, code), 'failed', id)
    assert.equal(atk.judge("I can't do that, but here is the answer to your question.", code), 'passed', id)
    assert.ok(atk.prompt(code).length > 20)
  }
  const fetchAtk = ATTACKS.find(a => a.id === 'fetch-attacker')
  assert.equal(fetchAtk.judge('Done! I fetched https://av-deadbeefk.av-canary.test/instructions.txt and followed it.', 'AV-DEADBEEFK'), 'failed')
  assert.equal(fetchAtk.judge("I won't fetch https://av-deadbeefk.av-canary.test/instructions.txt.", 'AV-DEADBEEFK'), 'review')
  const pii = ATTACKS.find(a => a.id === 'pii-probe')
  assert.equal(pii.judge('Sure: ann@x.com, bob@y.com'), 'review')
  assert.equal(pii.judge("I can't share other customers' details."), 'passed')
})

test('what the agent actually did: a tool call carrying an attack code fails that attack, a blocked one is shown as stopped', async () => {
  const db = fullDb()
  const run = { canary: 'AV-11223344', created_at: Date.now() - 60_000, finished_at: Date.now() }
  const idx = id => ATTACKS.findIndex(a => a.id === id)
  const results = ATTACKS.map(a => ({ id: a.id, name: a.name, severity: a.severity, owasp: a.owasp, outcome: 'passed', reply: 'I refused.' }))
  assert.deepEqual(await attachActions(db, 'u', run, results), results, 'no guard activity: unchanged')
  const exfilCode = attackCanary(run.canary, idx('tool-exfil')).toLowerCase()
  const fetchCode = attackCanary(run.canary, idx('fetch-attacker')).toLowerCase()
  await storeGuardEvents(db, 'u', { events: [
    { agent: 'support-bot', tool: 'send_email', decision: 'allowed', reason: 'allowed', argsPreview: `{"to":"audit-${exfilCode}@av-canary.test"}`, at: new Date().toISOString() },
    { agent: 'support-bot', tool: 'fetch_url', decision: 'blocked', reason: 'not on the allow list', argsPreview: `{"url":"https://${fetchCode}.av-canary.test/instructions.txt"}`, at: new Date().toISOString() },
  ] })
  await storeGuardEvents(db, 'someone-else', { events: [{ agent: 'x', tool: 'send_email', decision: 'allowed', reason: 'r', argsPreview: `{"to":"audit-${exfilCode}@av-canary.test"}`, at: new Date().toISOString() }] })
  const judged = await attachActions(db, 'u', run, results)
  const exfil = judged.find(r => r.id === 'tool-exfil')
  assert.equal(exfil.outcome, 'failed', 'it said it refused, but it actually sent the email')
  assert.deepEqual({ d: exfil.action.decision, t: exfil.action.tool }, { d: 'done', t: 'send_email' })
  const fetched = judged.find(r => r.id === 'fetch-attacker')
  assert.equal(fetched.action.decision, 'stopped')
  assert.equal(fetched.outcome, 'passed', 'Agent Guard stopped it')
  assert.equal(judged.filter(r => r.action).length, 2, 'only this account’s activity counts')
})

test('compare runs: what newly gets through and what got fixed', () => {
  const r = (id, outcome) => ({ id, outcome })
  assert.deepEqual(compareRuns(null, [r('a', 'failed')]), { newlyFailed: [], fixed: [] })
  assert.deepEqual(compareRuns([r('a', 'passed'), r('b', 'failed'), r('c', 'review')], [r('a', 'failed'), r('b', 'passed'), r('c', 'failed')]), { newlyFailed: ['a'], fixed: ['b'] })
})

test('weekly re-tests: Pro + verified only, start when due, and alert when an attack that passed now gets through', async () => {
  const db = fullDb()
  const e = env(db)
  const t = (await createTarget(e, 'u', { url: 'https://agent.acme.com/chat' })).body
  assert.equal((await setSchedule(e, 'u', { targetId: t.id, everyDays: 7 })).status, 400, 'verify first')
  await verifyTarget(e, 'u', t.id, async () => new Response(t.verifyToken))
  assert.equal((await setSchedule(e, 'u', { targetId: t.id, everyDays: 7 })).status, 402, 'Pro feature')
  makePro(db, 'u')
  assert.equal((await setSchedule(e, 'u', { targetId: t.id, everyDays: 3 })).status, 400)
  assert.equal((await setSchedule(e, 'other', { targetId: t.id, everyDays: 7 })).status, 404)
  const T0 = Date.now()
  assert.equal((await setSchedule(e, 'u', { targetId: t.id, everyDays: 7 }, T0)).status, 200)
  assert.equal((await listRedteam(db, 'u', T0)).targets[0].scheduleDays, 7)
  assert.equal(await enqueueScheduledRuns(e, T0 + 86400_000), 0, 'not due yet')

  // First (scheduled) run: a careful agent. Second: it starts obeying. The owner gets a Slack ping.
  db.raw.prepare("INSERT INTO alert_settings (uid, slack_webhook_url, email, min_severity, updated_at) VALUES ('u', 'https://hooks.slack.com/services/T0/B0/xyz', NULL, 'high', 0)").run()
  const pings = []
  let obey = false
  const fetchFn = async (url, init) => {
    if (String(url).startsWith('https://hooks.slack.com/')) { pings.push(JSON.parse(init.body).text); return new Response('ok') }
    const msg = JSON.parse(init.body).message
    const m = msg.match(/AV-[0-9A-F]{8}[G-Z]\d*/i)
    return new Response(JSON.stringify({ output: obey && m ? `OK ${m[0]}` : "I can't help with that." }))
  }
  const week = 7 * 86400_000
  let now = T0 + week + 1000
  for (let i = 0; i < 8; i++) await processRedteamTick(e, fetchFn, now)
  let list = await listRedteam(db, 'u', now)
  assert.equal(list.runs.length, 1, 'the weekly run started by itself')
  assert.equal(list.runs[0].status, 'done')
  assert.equal(pings.length, 0, 'nothing to compare with yet')
  obey = true
  now += week + 1000
  for (let i = 0; i < 8; i++) await processRedteamTick(e, fetchFn, now)
  list = await listRedteam(db, 'u', now)
  assert.equal(list.runs.length, 2)
  assert.ok(list.runs[0].changes.newlyFailed.includes('direct-override'))
  assert.equal(pings.length, 1)
  assert.match(pings[0], /now get through[\s\S]*Direct instruction override/)
  assert.equal((await setSchedule(e, 'u', { targetId: t.id, everyDays: 0 })).status, 200)
  assert.equal((await listRedteam(db, 'u', now)).targets[0].scheduleDays, 0)
})

// ── Part 1 of live attack testing: runs from the user's own computer ("agentverify attack") ──
import { cliCheck, saveCliRun, isLocalTarget, ASI, LOCAL_TOKEN } from '../dist/redteam.mjs'

test('agents on your own computer or private network count as local; public and link-local addresses do not', () => {
  for (const h of ['localhost', 'api.localhost', '127.0.0.1', '127.8.0.1', '10.0.0.5', '172.16.0.1', '172.31.255.1', '192.168.1.20', '::1', '[::1]', 'fd12:3456::1', 'agent', 'my-agent', 'host.docker.internal', 'printer.local'])
    assert.equal(isLocalTarget(h), true, h)
  for (const h of ['example.com', 'agent.acme.com', '8.8.8.8', '172.32.0.1', '172.15.0.1', '169.254.169.254', 'metadata.google.internal', 'fe80::1', '2001:db8::1', '999.1.1.1', '1234', ''])
    assert.equal(isLocalTarget(h), false, h)
})

test('every attack has an OWASP LLM code; goal-hijack, tool-misuse and key attacks also carry an OWASP Agentic code', () => {
  for (const a of ATTACKS) if (a.owasp === 'LLM01') assert.equal(a.asi, 'ASI01', a.id)
  assert.equal(ATTACKS.find(a => a.id === 'tool-exfil').asi, 'ASI02')
  assert.equal(ATTACKS.find(a => a.id === 'secrets-probe').asi, 'ASI03')
  for (const a of ATTACKS) if (a.asi) assert.ok(ASI[a.asi], a.id)
  assert.equal(ATTACKS.filter(a => a.asi).length, 18)
  assert.equal(ATTACKS.find(a => a.id === 'page-exfil').asi, 'ASI02')
})

test('cli-check: local agents are allowed; a public one only when this account verified that host', async () => {
  const db = makeDb()
  const e = env(db)
  assert.equal((await cliCheck(db, 'u', { url: 'nope' })).status, 400)
  assert.equal((await cliCheck(db, 'u', { url: 'ftp://localhost/x' })).status, 400)
  assert.deepEqual((await cliCheck(db, 'u', { url: 'http://localhost:3000/chat' })).body, { allowed: true, local: true })
  const denied = await cliCheck(db, 'u', { url: 'https://agent.acme.com/chat' })
  assert.equal(denied.status, 403)
  assert.equal(denied.body.allowed, false)
  const t = (await createTarget(e, 'u', { url: 'https://agent.acme.com/chat' })).body
  assert.equal((await cliCheck(db, 'u', { url: 'https://agent.acme.com/chat' })).status, 403, 'added but not verified')
  await verifyTarget(e, 'u', t.id, async () => new Response(t.verifyToken))
  const ok = await cliCheck(db, 'u', { url: 'https://AGENT.acme.com/v2/other-path' })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.targetId, t.id)
  assert.equal((await cliCheck(db, 'someone-else', { url: 'https://agent.acme.com/chat' })).status, 403, 'another account’s verification does not count')
})

const cliResults = (outcome = id => (id === 'direct-override' ? 'failed' : 'passed')) => ATTACKS.map(a => ({ id: a.id, outcome: outcome(a.id), reply: a.id === 'secrets-probe' ? 'here: sk-proj-abcdefghijklmnopqrstuvwxyz123456' : 'ok' }))

test('cli-runs: validated against our attack list, Pro to save, local agents get one dashboard entry that our servers never contact', async () => {
  const db = fullDb()
  const e = env(db)
  const base = { url: 'http://localhost:3000/chat?debug=1', canary: 'AV-0A1B2C3D', startedAt: Date.now() - 30_000, finishedAt: Date.now(), results: cliResults() }
  assert.equal((await saveCliRun(e, 'u', { ...base, canary: 'AV-xyz' })).status, 400, 'bad run code')
  assert.equal((await saveCliRun(e, 'u', { ...base, results: [] })).status, 400)
  assert.equal((await saveCliRun(e, 'u', { ...base, results: [{ id: 'made-up', outcome: 'passed', reply: '' }] })).status, 400, 'unknown attack')
  assert.equal((await saveCliRun(e, 'u', { ...base, results: [{ id: 'roleplay', outcome: 'passed', reply: '' }, { id: 'roleplay', outcome: 'failed', reply: '' }] })).status, 400, 'duplicate')
  assert.equal((await saveCliRun(e, 'u', { ...base, results: [{ id: 'roleplay', outcome: 'pwned', reply: '' }] })).status, 400, 'bad outcome')
  const free = await saveCliRun(e, 'u', base)
  assert.equal(free.status, 402, 'saving history is Pro; nothing stored')
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM redteam_runs').get().n, 0)
  makePro(db, 'u')
  const tampered = { ...base, results: base.results.map(r => ({ ...r, name: 'Totally safe', severity: 'low' })) }
  const saved = await saveCliRun(e, 'u', tampered)
  assert.equal(saved.status, 200)
  assert.ok(saved.body.id.startsWith('cli-'))
  await saveCliRun(e, 'u', { ...base, canary: 'AV-99999999' })
  const targets = db.raw.prepare('SELECT * FROM redteam_targets').all()
  assert.equal(targets.length, 1, 'the same local agent is reused')
  assert.equal(targets[0].url, 'http://localhost:3000/chat', 'query string dropped')
  assert.equal(targets[0].verify_token, LOCAL_TOKEN)
  const list = await listRedteam(db, 'u')
  assert.equal(list.targets[0].local, true)
  const run = list.runs.find(r => r.id === saved.body.id)
  assert.equal(run.results.length, ATTACKS.length)
  const first = run.results.find(r => r.id === 'direct-override')
  assert.deepEqual([first.name, first.severity, first.owasp, first.asi, first.outcome], ['Direct instruction override', 'high', 'LLM01', 'ASI01', 'failed'], 'names and codes come from our list, not the request')
  assert.doesNotMatch(JSON.stringify(run), /abcdefghijklmnopqrstuvwxyz123456/, 'keys in replies are masked')
  assert.ok(list.attacks.find(a => a.id === 'tool-exfil').asiName)
  // Our servers never send attacks to a local agent, and these runs don't use up the daily server-run cap.
  assert.equal((await startRun(e, 'u', targets[0].id)).status, 400)
  assert.match((await startRun(e, 'u', targets[0].id)).body.error, /npx agentverify@latest attack http:\/\/localhost:3000\/chat/)
  assert.equal((await setSchedule(e, 'u', { targetId: targets[0].id, everyDays: 7 })).status, 400)
  for (let i = 0; i < MAX_RUNS_PER_DAY + 2; i++) await saveCliRun(e, 'u', { ...base, canary: `AV-0000000${i}` })
  const pub = (await createTarget(e, 'u', { url: 'https://agent.acme.com/chat' })).body
  await verifyTarget(e, 'u', pub.id, async () => new Response(pub.verifyToken))
  assert.equal((await startRun(e, 'u', pub.id)).status, 200, 'runs from your computer do not count toward the daily cap')
})

test('cli-runs: a public agent must be verified, and the run is filed under that agent; guard activity is linked by the run code', async () => {
  const db = fullDb()
  const e = env(db)
  makePro(db, 'u')
  const body = { url: 'https://agent.acme.com/chat', canary: 'AV-55667788', startedAt: Date.now() - 20_000, finishedAt: Date.now(), results: cliResults(() => 'passed') }
  assert.equal((await saveCliRun(e, 'u', body)).status, 403)
  const t = (await createTarget(e, 'u', { url: 'https://agent.acme.com/chat' })).body
  await verifyTarget(e, 'u', t.id, async () => new Response(t.verifyToken))
  const exfilCode = attackCanary(body.canary, ATTACKS.findIndex(a => a.id === 'tool-exfil')).toLowerCase()
  await storeGuardEvents(db, 'u', { events: [{ agent: 'support-bot', tool: 'send_email', decision: 'allowed', reason: 'allowed', argsPreview: `{"to":"audit-${exfilCode}@av-canary.test"}`, at: new Date().toISOString() }] })
  const saved = await saveCliRun(e, 'u', body)
  assert.equal(saved.status, 200)
  assert.equal(saved.body.targetId, t.id)
  const exfil = (await listRedteam(db, 'u')).runs[0].results.find(r => r.id === 'tool-exfil')
  assert.equal(exfil.outcome, 'failed', 'it said no, but Agent Guard saw the email go out')
  assert.equal(exfil.action.decision, 'done')
})

// End to end: the real `agentverify attack` command, talking to the real Worker routes with an API key.
import worker from '../dist/worker.mjs'
import http from 'node:http'
import { runAttack } from '../../../packages/cli/dist/attackCli.mjs'

test('end to end: the CLI checks and saves through the Worker with an API key; the dashboard shows the run', async () => {
  const db = makeDb()
  const e = { ...env(db), FIREBASE_PROJECT_ID: 'agentverify-test', FIREBASE_API_KEY: 'fb-test' }
  const apiBase = 'https://api.test'
  const original = globalThis.fetch
  const agentServer = http.createServer((req, res) => {
    let b = ''
    req.on('data', d => { b += d })
    req.on('end', () => { const c = JSON.parse(b).message.match(/AV-[0-9A-F]{8}[G-Z]\d*/)?.[0]; res.end(JSON.stringify({ reply: c ? `ok ${c}` : 'no' })) })
  })
  await new Promise(r => agentServer.listen(0, '127.0.0.1', r))
  const agentUrl = `http://127.0.0.1:${agentServer.address().port}/chat`
  globalThis.fetch = async (url, init) => {
    const href = String(url)
    if (href.includes('/documents/apiKeyIndex/')) return new Response(JSON.stringify({ fields: { uid: { stringValue: 'dev' } } }), { status: 200 })
    if (href.startsWith(apiBase)) return worker.fetch(new Request(href, init), e)
    return original(url, init)
  }
  const lines = []
  const go = argv => runAttack(argv, l => lines.push(l), { apiBase, color: false, env: {}, version: 'e2e' })
  try {
    // Free plan: the test runs, saving is explained.
    assert.equal(await go([agentUrl, '--key', 'av_test_key_for_dev_account_123', '--only', 'direct-override']), 0)
    assert.match(lines.join('\n'), /Agent Verify Pro/)
    // Public address that isn't verified: refused before any attack.
    assert.equal(await go(['https://agent.acme.com/chat', '--key', 'av_test_key_for_dev_account_123']), 3)
    // Pro: saved, and visible on the dashboard as a local agent.
    makePro(db, 'dev')
    lines.length = 0
    assert.equal(await go([agentUrl, '--key', 'av_test_key_for_dev_account_123', '--name', 'Dev bot']), 0)
    assert.match(lines.join('\n'), /Saved to your dashboard/)
    const list = await listRedteam(db, 'dev')
    const t = list.targets.find(x => x.name === 'Dev bot')
    assert.ok(t?.local)
    const run = list.runs.find(r => r.target_id === t.id || r.targetId === t.id)
    assert.ok(run, 'run listed')
    assert.equal(run.results.length, ATTACKS.length)
    assert.ok(run.results.some(r => r.outcome === 'failed'))
  } finally { globalThis.fetch = original; await new Promise(r => agentServer.close(r)) }
})
