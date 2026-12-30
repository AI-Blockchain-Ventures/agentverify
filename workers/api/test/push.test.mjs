// Phone notifications: encryption matches the standard, messages reach only the right person's devices, and a
// notification can block a request but can never allow one.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from '../dist/worker.mjs'
import { addDevice, blockCode, encryptPush, isPushEndpoint, listDevices, pushTo, removeDevice, vapidHeader } from '../dist/push.mjs'
import { RULE_TITLES, blockFromNotification, createApproval, createTestApproval, decideApproval, getApproval } from '../dist/guardApprovals.mjs'
import { validatePolicy } from '../dist/guardPolicy.mjs'

const un = s => new Uint8Array(Buffer.from(s, 'base64url')), b64 = b => Buffer.from(b).toString('base64url')
const NOW = Date.parse('2026-12-25T12:00:00Z')

function makeDb() {
  const db = new DatabaseSync(':memory:')
  for (const f of ['billing.sql', 'team.sql', 'guard.sql', 'github.sql']) db.exec(readFileSync(new URL(`../schema/${f}`, import.meta.url), 'utf8'))
  return { raw: db, prepare(q) { const st = db.prepare(q); let v = []; const api = { bind(...x) { v = x.map(y => y ?? null); return api }, async first() { return st.get(...v) ?? null }, async run() { return { success: true, meta: { changes: Number(st.run(...v).changes) } } }, async all() { return { results: st.all(...v) } } }; return api } }
}
async function makeEnv() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  return { BILLING_DB: makeDb(), FIREBASE_PROJECT_ID: 'agentverify-test', VAPID_PUBLIC_KEY: b64(await crypto.subtle.exportKey('raw', k.publicKey)), VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', k.privateKey)).d, verifyKey: k.publicKey }
}
/** A pretend phone: makes real browser keys and can open what we send it. */
async function phone(n) {
  const keys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16))
  return {
    sub: { endpoint: `https://fcm.googleapis.com/fcm/send/phone-${n}`, keys: { p256dh: b64(pub), auth: b64(auth) }, label: `Phone ${n}` },
    async open(body) {
      const salt = body.slice(0, 16), idlen = body[20], theirs = body.slice(21, 21 + idlen), sealed = body.slice(21 + idlen)
      const their = await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
      const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: their }, keys.privateKey, 256)
      const hk = async (s, ikm, info, len) => crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8)
      const ikm = await hk(auth, shared, Buffer.concat([Buffer.from('WebPush: info\0'), pub, theirs]), 32)
      const cek = await crypto.subtle.importKey('raw', await hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt'])
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12) }, cek, sealed))
      assert.equal(plain.at(-1), 2)
      return JSON.parse(Buffer.from(plain.slice(0, -1)).toString())
    },
  }
}
const ask = (o = {}) => ({ agent: 'Cursor · shop · laptop', tool: 'shell', preview: 'shell: npm install left-pad', reason: 'installs a new package', rule: 'install-package', ...o })
const outbox = (status = 201) => { const sent = []; return { sent, f: async (url, init) => { sent.push({ url, ...init }); return new Response(null, { status }) } } }

test('encryption matches the example in the standard (RFC 8291)', async () => {
  const pub = un('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8')
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(pub.slice(1, 33)), y: b64(pub.slice(33)), ext: true }, alg = { name: 'ECDH', namedCurve: 'P-256' }
  const keys = { publicKey: await crypto.subtle.importKey('jwk', jwk, alg, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg, true, ['deriveBits']) }
  const out = await encryptPush(new TextEncoder().encode('When I grow up, I want to be a watermelon'), 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', { salt: un('DGv6ra1nlYgDCS1FRnbzlw'), keys })
  assert.equal(b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
})

test('the signature is valid and made out to the right push service', async () => {
  const env = await makeEnv()
  const h = await vapidHeader(env, 'https://web.push.apple.com/abc', NOW)
  const [, t, k] = h.match(/^vapid t=([^,]+), k=(.+)$/), [a, b, sig] = t.split('.')
  assert.equal(k, env.VAPID_PUBLIC_KEY)
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, env.verifyKey, un(sig), new TextEncoder().encode(`${a}.${b}`)))
  const claims = JSON.parse(Buffer.from(b, 'base64url'))
  assert.equal(claims.aud, 'https://web.push.apple.com')
  assert.ok(claims.exp * 1000 - NOW <= 24 * 3600_000)
})

test('only real push services are accepted', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-by3p.notify.windows.com/w/?token=x']) assert.equal(isPushEndpoint(ok), true, ok)
  for (const bad of ['http://fcm.googleapis.com/x', 'https://evil.test/', 'https://fcm.googleapis.com.evil.test/x', 'https://evilpush.apple.com.co/x', 'https://evilnotify.windows.com/x', 'https://169.254.169.254/', 'https://a@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', '', null]) assert.equal(isPushEndpoint(bad), false, String(bad))
})

test('a request reaches this person\'s phone with a plain title, and nobody else\'s', async () => {
  const env = await makeEnv(), mine = await phone(1), other = await phone(2), box = outbox()
  assert.equal((await addDevice(env, 'me', mine.sub)).status, 200)
  await addDevice(env, 'someone-else', other.sub)
  const r = (await createApproval(env, 'me', ask({ preview: 'shell: npm install left-pad TOKEN=abc123' }), { now: NOW, fetchFn: box.f, api: 'https://api.test' })).body
  assert.equal(box.sent.length, 1)
  assert.equal(box.sent[0].url, mine.sub.endpoint)
  assert.equal(box.sent[0].headers.Urgency, 'high')
  const m = await mine.open(new Uint8Array(box.sent[0].body))
  assert.equal(m.title, 'Cursor wants to: Install a package')
  assert.equal(m.url, `/agentverify/allow/?id=${r.id}`)
  assert.doesNotMatch(m.body, /abc123/, 'secrets stay masked')
  assert.doesNotMatch(Buffer.from(box.sent[0].body).toString('latin1'), /left-pad/, 'the push service cannot read it')
})

test('the Block button in a notification blocks that one request and can never allow', async () => {
  const env = await makeEnv(), mine = await phone(1), other = await phone(2), box = outbox()
  await addDevice(env, 'me', mine.sub); await addDevice(env, 'stranger', other.sub)
  const o = { now: NOW, fetchFn: box.f }
  const a = (await createApproval(env, 'me', ask(), o)).body, b = (await createApproval(env, 'me', ask(), o)).body
  const m = await mine.open(new Uint8Array(box.sent[0].body))
  assert.equal((await blockFromNotification(env, b.id, m, NOW)).status, 403, 'the code only fits its own request')
  assert.equal((await blockFromNotification(env, a.id, { device: m.device, code: 'A'.repeat(43) }, NOW)).status, 403)
  assert.equal((await blockFromNotification(env, a.id, {}, NOW)).status, 403)
  // A stranger's genuine device can't touch someone else's request.
  const theirs = (await listDevices(env, 'stranger')).body.devices[0].id
  assert.equal((await blockFromNotification(env, a.id, { device: theirs, code: await blockCode(other.sub.keys.auth, a.id) }, NOW)).status, 404)
  const out = await blockFromNotification(env, a.id, { ...m, decision: 'approve' }, NOW + 1000)
  assert.deepEqual([out.status, out.body.status], [200, 'denied'], 'asking it to approve still blocks')
  assert.equal((await getApproval(env, 'me', a.id, NOW + 2000)).body.status, 'denied')
  assert.equal((await decideApproval(env, 'me', a.id, { decision: 'approve' }, NOW + 3000)).status, 409, 'a block is final')
  // Too late, or a removed phone: refused.
  assert.equal((await blockFromNotification(env, b.id, await mine.open(new Uint8Array(box.sent[1].body)), NOW + 500_000)).status, 409)
  await removeDevice(env, 'me', { id: m.device })
  assert.equal((await blockFromNotification(env, b.id, await mine.open(new Uint8Array(box.sent[1].body)), NOW)).status, 403)
})

test('devices: bad ones refused, dead ones forgotten, moved ones change owner, 10 at most', async () => {
  const env = await makeEnv(), p = await phone(1)
  assert.equal((await addDevice(env, 'me', { ...p.sub, endpoint: 'https://evil.test/x' })).status, 400)
  assert.equal((await addDevice(env, 'me', { ...p.sub, keys: { p256dh: 'x', auth: 'y' } })).status, 400)
  assert.equal((await addDevice(env, 'me', { ...p.sub, keys: { ...p.sub.keys, p256dh: 'B' + 'A'.repeat(86) } })).status, 400, 'not a real key')
  await addDevice(env, 'me', p.sub); await addDevice(env, 'me', p.sub)
  assert.equal((await listDevices(env, 'me')).body.devices.length, 1, 'adding twice keeps one')
  const old = (await listDevices(env, 'me')).body.devices[0].id
  await addDevice(env, 'new-owner', p.sub)
  assert.equal((await listDevices(env, 'me')).body.devices.length, 0)
  assert.notEqual((await listDevices(env, 'new-owner')).body.devices[0].id, old)
  assert.equal((await removeDevice(env, 'me', { endpoint: p.sub.endpoint })).status, 200)
  assert.equal((await listDevices(env, 'new-owner')).body.devices.length, 1, 'you can only remove your own')
  await pushTo(env, ['new-owner'], { title: 't', body: 'b', url: '/', tag: 'x' }, 60, outbox(410).f)
  assert.equal((await listDevices(env, 'new-owner')).body.devices.length, 0, 'a phone that turned it off is forgotten')
  for (let i = 0; i < 10; i++) assert.equal((await addDevice(env, 'me', (await phone(100 + i)).sub)).status, 200)
  assert.equal((await addDevice(env, 'me', (await phone(200)).sub)).status, 409)
})

test('a broken push service never stops the request; without keys, notifications are simply off', async () => {
  const env = await makeEnv()
  await addDevice(env, 'me', (await phone(1)).sub)
  assert.equal((await createApproval(env, 'me', ask(), { now: NOW, fetchFn: async () => { throw new Error('down') } })).status, 200)
  const off = { ...env, VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: undefined }
  assert.equal((await listDevices(off, 'me')).body.available, false)
  assert.equal((await addDevice(off, 'me', (await phone(2)).sub)).status, 503)
  assert.equal((await createApproval(off, 'me', ask(), { now: NOW })).status, 200)
})

test('test question, long commands, and invisible characters', async () => {
  const env = await makeEnv()
  const t = (await createTestApproval(env, 'me', { now: NOW })).body
  assert.equal(t.title, 'Check that your phone works')
  const r = (await createApproval(env, 'me', ask({ preview: `shell: echo ${'x'.repeat(700)} && rm -rf build \u202Eevil\u200B` }), { now: NOW })).body
  assert.match(r.preview, /rm -rf build evil$/, 'the end of a long command is shown and hidden characters are gone')
  assert.equal(validatePolicy({ whenUnattended: 'phone' }).policy.whenUnattended, 'phone')
})

test('every built-in "ask" rule has a plain title', () => {
  const src = readFileSync(new URL('../../../packages/cli/src/codingGuard.ts', import.meta.url), 'utf8')
  const asks = src.split('\n').filter(l => /^\s*\{ id: '/.test(l) && /decision: 'ask'/.test(l)).map(l => l.match(/id: '([^']+)'/)[1])
  assert.ok(asks.length > 15)
  assert.deepEqual(asks.filter(id => !RULE_TITLES[id]), [])
})

test('routes: an API key can never add a phone, and the open Block route needs a real code', async () => {
  const env = await makeEnv(), original = globalThis.fetch
  globalThis.fetch = async url => String(url).includes('/apiKeyIndex/') ? new Response(JSON.stringify({ fields: { uid: { stringValue: 'me' } } }), { status: 200 }) : new Response('{}', { status: 404 })
  const call = (method, path, body, token) => worker.fetch(new Request(`https://api.test${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), { ...env, FIREBASE_API_KEY: 'k', API_KEYS_ISSUED_AFTER: undefined })
  try {
    const key = 'av_test_key_for_dev_account_123'
    for (const [m, p] of [['GET', '/v1/push'], ['POST', '/v1/push'], ['POST', '/v1/push/test'], ['DELETE', '/v1/push?id=x']]) {
      assert.equal((await call(m, p, m === 'POST' ? {} : undefined)).status, 401, `${m} ${p} signed out`)
      assert.equal((await call(m, p, m === 'POST' ? {} : undefined, key)).status, 403, `${m} ${p} with an API key`)
    }
    const r = (await createApproval(env, 'me', ask())).body
    assert.equal((await call('POST', `/v1/guard/approvals/${r.id}/block`, { device: 'dev_' + 'a'.repeat(24), code: 'A'.repeat(43) })).status, 403)
    assert.equal((await getApproval(env, 'me', r.id)).body.status, 'pending')
  } finally { globalThis.fetch = original }
})
