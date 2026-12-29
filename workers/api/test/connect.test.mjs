// Connecting a computer with one tap: only a signed-in person can answer, once, and the server never sees the key.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../dist/worker.mjs'
import { answerConnect, pickupConnect, readConnect, startConnect } from '../dist/connect.mjs'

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
const publicKey = 'B'.repeat(87), sealed = { key: 'C'.repeat(87), iv: 'D'.repeat(16), data: 'E'.repeat(70) }
const start = (env, now) => startConnect(env, { name: 'devin-pc', ais: ['Codex', '<b>x'], publicKey }, now).then(r => r.body)

test('start, look, connect, pick up; only one answer counts', async () => {
  const db = makeDb(), env = baseEnv(db), s = await start(env)
  assert.match(s.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/); assert.equal(s.url, `https://aimodularity.com/agentverify/connect/?code=${s.code}`)
  assert.equal((await pickupConnect(env, { secret: s.secret })).body.status, 'pending')
  const seen = (await readConnect(env, s.code)).body
  assert.equal(seen.name, 'devin-pc'); assert.deepEqual(seen.ais, ['Codex', 'bx']); assert.ok(!JSON.stringify(seen).includes(s.secret))
  assert.ok(!JSON.stringify(db.raw.prepare('SELECT * FROM connect_requests').all()).includes(s.secret), 'only its fingerprint is stored')
  assert.equal((await answerConnect(env, s.code, { allow: true })).status, 400, 'no key, no connection')
  assert.equal((await answerConnect(env, s.code, { allow: true, sealed })).status, 200)
  assert.equal((await answerConnect(env, s.code, { allow: false })).status, 409)
  assert.deepEqual((await pickupConnect(env, { secret: s.secret })).body, { status: 'approved', sealed })
  assert.equal((await pickupConnect(env, { secret: s.secret }, Date.now() + 23 * 3600_000)).body.status, 'approved', 'the computer may be asleep')
  assert.equal((await pickupConnect(env, { secret: s.secret }, Date.now() + 25 * 3600_000)).body.status, 'expired')
})

test('denied, expired, wrong code and wrong secret all give nothing', async () => {
  const env = baseEnv(makeDb()), now = Date.now(), s = await start(env, now)
  await answerConnect(env, s.code, { allow: false }, now)
  assert.deepEqual((await pickupConnect(env, { secret: s.secret }, now)).body, { status: 'denied' })
  const later = now + 16 * 60_000, old = await start(env, now)
  assert.equal((await readConnect(env, old.code, later)).status, 404)
  assert.equal((await answerConnect(env, old.code, { allow: true, sealed }, later)).status, 404)
  assert.deepEqual((await pickupConnect(env, { secret: old.secret }, later)).body, { status: 'expired' })
  assert.deepEqual((await pickupConnect(env, { secret: '0'.repeat(64) }, now)).body, { status: 'expired' })
  assert.equal((await readConnect(env, "' OR 1=1")).status, 404)
  assert.equal((await startConnect(env, { publicKey: 'short' })).status, 400)
})

test('route: anyone can ask, but only a signed-in person can look or answer, never an API key', async () => {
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
    const s = await (await worker.fetch(new Request('https://api.test/v1/connect', { method: 'POST', body: JSON.stringify({ name: 'pc', publicKey }) }), env)).json()
    const path = `/v1/connect/${s.code}`
    assert.equal((await worker.fetch(new Request(`https://api.test${path}`), env)).status, 401)
    assert.equal((await call('GET', path, apiKey)).status, 403)
    assert.equal((await call('POST', path, apiKey, { allow: true, sealed })).status, 403, 'an AI must not connect itself')
    assert.equal((await call('GET', path, userToken)).status, 200)
    assert.equal((await call('POST', path, userToken, { allow: true, sealed })).status, 200)
    const got = await worker.fetch(new Request('https://api.test/v1/connect/pickup', { method: 'POST', body: JSON.stringify({ secret: s.secret }) }), env)
    assert.equal((await got.json()).status, 'approved')
  } finally {
    globalThis.fetch = original
  }
})
