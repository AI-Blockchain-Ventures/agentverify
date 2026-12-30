// "Stop all AIs": who can use it, what it covers, and that nothing can be allowed while it is on.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../dist/worker.mjs'
import { createApproval, decideApproval, getApproval } from '../dist/guardApprovals.mjs'
import { setStop, stopForGuard, stopForPerson } from '../dist/guardStop.mjs'
import { addMember } from '../dist/team.mjs'

const TEAM_PRICE = 'price_team_test'
const b64url = s => Buffer.from(s).toString('base64url')

function makeDb() {
  const db = new DatabaseSync(':memory:')
  for (const f of ['billing.sql', 'team.sql', 'guard.sql', 'github.sql']) db.exec(readFileSync(new URL(`../schema/${f}`, import.meta.url), 'utf8'))
  return {
    raw: db,
    prepare(q) {
      const stmt = db.prepare(q)
      let vals = []
      const api = {
        bind(...v) { vals = v.map(x => (x === undefined ? null : typeof x === 'boolean' ? Number(x) : x)); return api },
        async first() { return stmt.get(...vals) ?? null },
        async run() { const r = stmt.run(...vals); return { success: true, meta: { changes: Number(r.changes) } } },
        async all() { return { results: stmt.all(...vals) } },
      }
      return api
    },
  }
}
const baseEnv = db => ({ BILLING_ENABLED: 'true', STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: 'whsec_test', STRIPE_PRO_PRICE_ID: 'price_pro', STRIPE_TEAM_PRICE_ID: TEAM_PRICE, BILLING_SUCCESS_URL: 'https://x/s', BILLING_CANCEL_URL: 'https://x/c', FIREBASE_PROJECT_ID: 'agentverify-test', BILLING_DB: db })
const ask = { agent: 'Codex · demo · laptop', tool: 'Bash', preview: 'shell: npm install lodash', reason: 'installs a package', rule: 'install-package' }
const stopped = async (env, uid) => (await stopForGuard(env, uid)).body.stopped

async function stripeSignature(payload, secret = 'whsec_test') {
  const t = Math.floor(Date.now() / 1000)
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`))
  return `t=${t},v1=${Buffer.from(digest).toString('hex')}`
}

test('stop blocks waiting questions, refuses new ones, and resume brings things back', async () => {
  const env = baseEnv(makeDb())
  assert.equal(await stopped(env, 'dev'), false)
  const { id } = (await createApproval(env, 'dev', ask)).body
  const r = await setStop(env, 'dev', { stopped: true })
  assert.equal(r.body.stopped, true); assert.equal(r.body.by, 'you'); assert.ok(r.body.since)
  assert.equal(await stopped(env, 'dev'), true)
  assert.equal(await stopped(env, 'stranger'), false, 'only this account')
  assert.equal((await getApproval(env, 'dev', id)).body.status, 'denied')
  assert.equal((await createApproval(env, 'dev', ask)).status, 423)
  const again = await setStop(env, 'dev', { stopped: true }, Date.now() + 60_000)
  assert.equal(again.body.since, r.body.since, 'a second tap keeps the first time')
  assert.equal((await setStop(env, 'dev', { stopped: 'no' })).status, 400)
  assert.equal(await stopped(env, 'dev'), true)
  assert.equal((await setStop(env, 'dev', { stopped: false })).body.stopped, false)
  assert.equal(await stopped(env, 'dev'), false)
  assert.equal((await createApproval(env, 'dev', ask)).status, 200)
})

test('nothing can be allowed while stopped, even a question that slipped in', async () => {
  const db = makeDb(), env = baseEnv(db)
  const { id } = (await createApproval(env, 'dev', ask)).body
  db.raw.prepare('INSERT INTO guard_stops (uid, stopped_ms) VALUES (?, ?)').run('dev', Date.now())
  assert.equal((await decideApproval(env, 'dev', id, { decision: 'approve' })).status, 409)
  assert.equal((await decideApproval(env, 'dev', id, { decision: 'deny' })).status, 200)
})

test('it says which AIs it reaches, once each, and none when nothing is connected', async () => {
  const env = baseEnv(makeDb())
  assert.deepEqual((await stopForPerson(env, 'dev')).body.ais, [])
  const now = Date.now(), DAY = 86400_000
  await stopForGuard(env, 'dev', 'Old one', now - 8 * DAY)
  await stopForGuard(env, 'dev', 'Cursor', now - DAY)
  for (const at of [now - 1000, now]) await stopForGuard(env, 'dev', 'Codex', at)
  await stopForGuard(env, 'dev', '<b>\u202e', now)
  assert.deepEqual((await stopForPerson(env, 'dev', now)).body.ais, ['b', 'Codex', 'Cursor'])
  assert.deepEqual((await stopForPerson(env, 'stranger', now)).body.ais, [])
  for (let i = 0; i < 80; i++) await stopForGuard(env, 'dev', `ai ${i}`, now)
  assert.equal(env.BILLING_DB.raw.prepare('SELECT COUNT(*) AS n FROM guard_seen').get().n, 50, 'one key cannot fill the table')
  assert.equal(await stopped(env, 'dev'), false)
})

test('a Team owner stops the whole team; a member cannot lift that, and only stops their own', async () => {
  const db = makeDb(), env = baseEnv(db)
  const payload = JSON.stringify({ id: 'evt_1', type: 'customer.subscription.updated', created: 1_800_000_001, data: { object: { object: 'subscription', id: 'sub_1', customer: 'cus_1', status: 'active', metadata: { uid: 'owner' }, current_period_end: 1_900_000_000, items: { data: [{ price: { id: TEAM_PRICE }, quantity: 3 }] } } } })
  assert.equal((await worker.fetch(new Request('https://api.test/v1/billing/webhook', { method: 'POST', headers: { 'Stripe-Signature': await stripeSignature(payload) }, body: payload }), env)).status, 200)
  await addMember('owner', { email: 'a@x.test' }, env, { resolveUid: async () => 'member-a' })
  await setStop(env, 'member-a', { stopped: true })
  assert.equal(await stopped(env, 'owner'), false)
  await setStop(env, 'member-a', { stopped: false })
  const { id } = (await createApproval(env, 'member-a', ask)).body
  await setStop(env, 'owner', { stopped: true })
  assert.equal((await getApproval(env, 'member-a', id)).body.status, 'denied')
  assert.equal(await stopped(env, 'member-a'), true)
  const tried = await setStop(env, 'member-a', { stopped: false })
  assert.equal(tried.body.stopped, true); assert.equal(tried.body.by, 'team-owner')
  await setStop(env, 'owner', { stopped: false })
  assert.equal(await stopped(env, 'member-a'), false)
})

test('route: an API key can check, but never stop or resume; a signed-in person can', async () => {
  const db = makeDb()
  const env = { ...baseEnv(db), FIREBASE_API_KEY: 'fb-test' }
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  Object.assign(jwk, { kid: 'k', alg: 'RS256', use: 'sig' })
  const now = Math.floor(Date.now() / 1000)
  const signed = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'k' }))}.${b64url(JSON.stringify({ aud: 'agentverify-test', iss: 'https://securetoken.google.com/agentverify-test', sub: 'dev', email: 'dev@x.test', iat: now, exp: now + 3600 }))}`
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(signed))
  const userToken = `${signed}.${Buffer.from(sig).toString('base64url')}`
  const apiKey = 'av_test_key_for_dev_account_123'
  const original = globalThis.fetch
  globalThis.fetch = async url => {
    const href = String(url)
    if (href.includes('securetoken@system.gserviceaccount.com')) return new Response(JSON.stringify({ keys: [jwk] }), { status: 200, headers: { 'content-type': 'application/json' } })
    if (href.includes('/documents/apiKeyIndex/')) return new Response(JSON.stringify({ fields: { uid: { stringValue: 'dev' } } }), { status: 200 })
    return new Response('{}', { status: 404 })
  }
  const call = (method, path, token, body) => worker.fetch(new Request(`https://api.test${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), env)
  try {
    assert.deepEqual(await (await call('GET', '/v1/guard/stop', apiKey)).json(), { stopped: false })
    assert.equal((await call('POST', '/v1/guard/stop', apiKey, { stopped: true })).status, 403)
    assert.equal((await call('POST', '/v1/guard/stop', userToken, { stopped: true })).status, 200)
    assert.deepEqual(await (await call('GET', '/v1/guard/stop', apiKey)).json(), { stopped: true })
    assert.equal((await call('POST', '/v1/guard/stop', apiKey, { stopped: false })).status, 403, 'an AI must never restart itself')
    assert.equal((await call('GET', '/v1/guard/stop', apiKey).then(r => r.json())).stopped, true)
    assert.equal((await worker.fetch(new Request('https://api.test/v1/guard/stop'), env)).status, 401)
  } finally {
    globalThis.fetch = original
  }
})
