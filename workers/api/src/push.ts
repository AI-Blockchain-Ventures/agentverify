/**
 * Phone notifications (Web Push) for approval requests.
 *
 * A signed-in person turns notifications on for a device; the browser gives us an address at its push service
 * (Google, Apple, Mozilla, Microsoft) and a key. Each message is encrypted for that one device (RFC 8291), so the
 * push service can't read what the agent wants to do. We sign as Agent Verify (VAPID, RFC 8292).
 *
 * A notification can only BLOCK by itself. Allowing always needs the signed-in page, so nobody can approve an
 * action from a locked phone.
 */
import type { D1Database } from './billing'

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>
type Result = { status: number; body: unknown }

export interface PushEnv {
  BILLING_DB?: D1Database
  /** Public half of the notification key (base64url, 65 bytes). Not secret. */
  VAPID_PUBLIC_KEY?: string
  /** Private half (base64url, 32 bytes). A `wrangler secret`, never in a file. */
  VAPID_PRIVATE_KEY?: string
}

export interface Device { id: string; uid: string; endpoint: string; p256dh: string; auth: string; label: string; created_ms: number; last_ok_ms: number | null }
export interface PushMessage { title: string; body: string; url: string; tag: string; id?: string; api?: string; device?: string; code?: string; expiresMs?: number }

const MAX_DEVICES = 10
const CONTACT = 'mailto:hello@aiblockchainventures.com'
/** Only real browser push services. Anything else could make our server call an address someone chose. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*push\.apple\.com$/, /^([\w-]+\.)*notify\.windows\.com$/]

const utf8 = (s: string) => new TextEncoder().encode(s)
export function b64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export function unb64url(s: string): Uint8Array {
  const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

export const pushReady = (env: PushEnv): boolean => !!(env.BILLING_DB && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY)

export function isPushEndpoint(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 1000) return false
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.some(h => h.test(u.hostname))
  } catch { return false }
}

async function hkdf(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, key, length * 8))
}

/** Encrypts one message for one device (RFC 8291, aes128gcm). `test` fixes the random parts for the RFC's example. */
export async function encryptPush(message: Uint8Array, p256dh: string, auth: string, test?: { salt: Uint8Array; keys: CryptoKeyPair }): Promise<Uint8Array> {
  const theirs = unb64url(p256dh)
  const theirKey = await crypto.subtle.importKey('raw', theirs as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ours = test?.keys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair)
  const ourPublic = new Uint8Array((await crypto.subtle.exportKey('raw', ours.publicKey)) as ArrayBuffer)
  // The Workers types call this field "$public"; the runtime (and every browser) uses "public".
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey } as unknown as Parameters<typeof crypto.subtle.deriveBits>[0], ours.privateKey, 256))
  const salt = test?.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const ikm = await hkdf(unb64url(auth), shared, concat(utf8('WebPush: info\0'), theirs, ourPublic), 32)
  const cek = await hkdf(salt, ikm, utf8('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, utf8('Content-Encoding: nonce\0'), 12)
  const aes = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt'])
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, aes, concat(message, new Uint8Array([2])) as BufferSource))
  return concat(salt, new Uint8Array([0, 0, 16, 0, ourPublic.length]), ourPublic, sealed)
}

/** The signed "this is Agent Verify" header the push service checks. */
export async function vapidHeader(env: PushEnv, endpoint: string, now = Date.now()): Promise<string> {
  const pub = unb64url(env.VAPID_PUBLIC_KEY!)
  const jwk = { kty: 'EC', crv: 'P-256', x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), d: env.VAPID_PRIVATE_KEY!, ext: true }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = b64url(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64url(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: CONTACT })))
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(`${head}.${claims}`)))
  return `vapid t=${head}.${claims}.${b64url(sig)}, k=${env.VAPID_PUBLIC_KEY}`
}

async function devicesFor(db: D1Database, uid: string): Promise<Device[]> {
  try {
    return (await db.prepare('SELECT * FROM push_devices WHERE uid = ? ORDER BY created_ms DESC LIMIT ?').bind(uid, MAX_DEVICES).all<Device>()).results ?? []
  } catch { return [] } // table not created yet
}

/** Proof that a Block tap came from a notification we sent to this device about this one request. */
async function blockKey(auth: string) {
  return crypto.subtle.importKey('raw', unb64url(auth) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}
export async function blockCode(auth: string, approvalId: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', await blockKey(auth), utf8(`agentverify-block:${approvalId}`))))
}

/** Whose device this is, if the code is genuine for this request. */
export async function deviceOwnerForBlock(db: D1Database, deviceId: unknown, code: unknown, approvalId: string): Promise<string | null> {
  if (typeof deviceId !== 'string' || typeof code !== 'string' || !/^dev_[0-9a-f]{24}$/.test(deviceId) || !/^[\w-]{43}$/.test(code)) return null
  const d = await db.prepare('SELECT * FROM push_devices WHERE id = ?').bind(deviceId).first<Device>()
  if (!d) return null
  const ok = await crypto.subtle.verify('HMAC', await blockKey(d.auth), unb64url(code) as BufferSource, utf8(`agentverify-block:${approvalId}`))
  return ok ? d.uid : null
}

/** Sends one message to every device of these people. Devices that turned notifications off are forgotten. */
export async function pushTo(env: PushEnv, uids: string[], message: PushMessage, ttlSeconds: number, fetchFn: FetchLike = fetch): Promise<{ sent: number; failed: number }> {
  if (!pushReady(env)) return { sent: 0, failed: 0 }
  const db = env.BILLING_DB!
  const devices = (await Promise.all([...new Set(uids)].map(u => devicesFor(db, u)))).flat()
  const results = await Promise.all(devices.map(async d => {
    try {
      if (!isPushEndpoint(d.endpoint)) return false
      const payload = { ...message, ...(message.id ? { device: d.id, code: await blockCode(d.auth, message.id) } : {}) }
      const res = await fetchFn(d.endpoint, {
        method: 'POST',
        redirect: 'manual',
        headers: { Authorization: await vapidHeader(env, d.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttlSeconds), Urgency: 'high' },
        body: (await encryptPush(utf8(JSON.stringify(payload)), d.p256dh, d.auth)) as unknown as BodyInit,
      })
      if (res.status === 404 || res.status === 410) await db.prepare('DELETE FROM push_devices WHERE id = ?').bind(d.id).run()
      else if (res.ok) await db.prepare('UPDATE push_devices SET last_ok_ms = ? WHERE id = ?').bind(Date.now(), d.id).run()
      else console.error('Phone notification refused:', res.status)
      return res.ok
    } catch (e) {
      console.error('Phone notification failed:', e instanceof Error ? e.message : e)
      return false
    }
  }))
  return { sent: results.filter(Boolean).length, failed: results.filter(r => !r).length }
}

/** GET /v1/push: is it switched on, the public key a browser needs, and this person's devices. */
export async function listDevices(env: PushEnv, uid: string): Promise<Result> {
  const devices = env.BILLING_DB ? await devicesFor(env.BILLING_DB, uid) : []
  return { status: 200, body: { available: pushReady(env), publicKey: pushReady(env) ? env.VAPID_PUBLIC_KEY : null, devices: devices.map(d => ({ id: d.id, label: d.label, addedAt: new Date(d.created_ms).toISOString(), lastSentAt: d.last_ok_ms ? new Date(d.last_ok_ms).toISOString() : null })) } }
}

/** POST /v1/push: add this device (or refresh it). A device belongs to whoever signed in on it last. */
export async function addDevice(env: PushEnv, uid: string, body: unknown, now = Date.now()): Promise<Result> {
  if (!pushReady(env)) return { status: 503, body: { error: 'Phone notifications are not switched on yet.' } }
  const b = (body ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown }; label?: unknown }
  const p256dh = typeof b.keys?.p256dh === 'string' ? b.keys.p256dh.replace(/=+$/, '') : ''
  const auth = typeof b.keys?.auth === 'string' ? b.keys.auth.replace(/=+$/, '') : ''
  if (!isPushEndpoint(b.endpoint) || !/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(auth)) return { status: 400, body: { error: 'This browser did not give a notification address we can use.' } }
  try { await crypto.subtle.importKey('raw', unb64url(p256dh) as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []) } catch { return { status: 400, body: { error: 'This browser did not give a notification address we can use.' } } }
  const db = env.BILLING_DB!
  const label = (typeof b.label === 'string' ? b.label : '').replace(/[^\w .,()'-]/g, '').trim().slice(0, 60) || 'Phone'
  const known = await db.prepare('SELECT id, uid FROM push_devices WHERE endpoint = ?').bind(b.endpoint).first<{ id: string; uid: string }>()
  if (known?.uid !== uid) {
    const n = await db.prepare('SELECT COUNT(*) AS n FROM push_devices WHERE uid = ?').bind(uid).first<{ n: number }>()
    if ((n?.n ?? 0) >= MAX_DEVICES) return { status: 409, body: { error: `You can have up to ${MAX_DEVICES} devices. Remove one first.` } }
  }
  const id = 'dev_' + Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join('')
  // A device that changes hands gets a new id, so old notifications can't act for the new person.
  await db.prepare('DELETE FROM push_devices WHERE endpoint = ? AND uid <> ?').bind(b.endpoint, uid).run()
  await db.prepare('INSERT INTO push_devices (id, uid, endpoint, p256dh, auth, label, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label')
    .bind(id, uid, b.endpoint, p256dh, auth, label, now).run()
  return listDevices(env, uid)
}

/** DELETE /v1/push?id=…  or  ?endpoint=… (this device). */
export async function removeDevice(env: PushEnv, uid: string, by: { id?: string | null; endpoint?: string | null }): Promise<Result> {
  if (!env.BILLING_DB) return { status: 503, body: { error: 'Not available' } }
  if (!by.id && !by.endpoint) return { status: 400, body: { error: 'Which device?' } }
  await env.BILLING_DB.prepare(`DELETE FROM push_devices WHERE uid = ? AND ${by.id ? 'id' : 'endpoint'} = ?`).bind(uid, by.id ?? by.endpoint).run()
  return listDevices(env, uid)
}
