/**
 * Connecting a computer to an account with one tap, so nobody copies an API key.
 *
 * 1. The CLI (often run by the person's AI) asks for a code and sends a public key it just made.
 * 2. The person opens the link, signs in, sees the computer's name and the same code, and presses Connect.
 * 3. Their browser encrypts the account's API key for that public key. This server only ever holds the locked version.
 * 4. The CLI, which alone knows the request's secret and the private key, picks it up.
 *
 * Only a signed-in person can answer. Requests last 15 minutes and take one answer; the locked answer then waits a day to be picked up.
 */
import type { BillingEnv } from './billing'

type Result = { status: number; body: unknown }
export const CONNECT_MINUTES = 15
const SITE = 'https://aimodularity.com/agentverify'
/** No vowels or look-alikes, so codes are easy to read out and never spell a word. */
const LETTERS = 'BCDFGHJKMNPQRTVWXZ2346789'
const CODE = /^[BCDFGHJKMNPQRTVWXZ2346789]{4}-[BCDFGHJKMNPQRTVWXZ2346789]{4}$/
const B64URL = /^[A-Za-z0-9_-]+$/

interface Row { secret_hash: string; code: string; name: string; ais: string; public_key: string; status: 'pending' | 'approved' | 'denied'; sealed: string | null; expires_ms: number }

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v : '').replace(/[^\p{L}\p{N} ._()'-]/gu, '').trim().slice(0, max)
const hash = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), x => x.toString(16).padStart(2, '0')).join('')
const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('')

function newCode(): string {
  let out = ''
  // 250 is the largest multiple of 25 below 256: dropping the rest keeps every letter equally likely.
  while (out.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 250 && out.length < 8) out += LETTERS[b % LETTERS.length]
  return `${out.slice(0, 4)}-${out.slice(4)}`
}

/** POST /v1/connect { name, ais, publicKey }: no account yet, so the route limits it by address. */
export async function startConnect(env: BillingEnv, body: unknown, now = Date.now()): Promise<Result> {
  const db = env.BILLING_DB
  if (!db) return { status: 503, body: { error: 'Not available' } }
  const b = (body ?? {}) as Record<string, unknown>
  const publicKey = typeof b.publicKey === 'string' && b.publicKey.length === 87 && B64URL.test(b.publicKey) ? b.publicKey : ''
  if (!publicKey) return { status: 400, body: { error: 'publicKey is required' } }
  const ais = (Array.isArray(b.ais) ? b.ais : []).slice(0, 8).map(a => clean(a, 30)).filter(Boolean)
  const secret = hex(32), code = newCode(), expires = now + CONNECT_MINUTES * 60_000
  await db.prepare('DELETE FROM connect_requests WHERE expires_ms < ?').bind(now).run()
  await db.prepare('INSERT INTO connect_requests (secret_hash, code, name, ais, public_key, status, expires_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(await hash(secret), code, clean(b.name, 60) || 'A computer', JSON.stringify(ais), publicKey, 'pending', expires).run()
  return { status: 200, body: { secret, code, url: `${SITE}/connect/?code=${code}`, expiresAt: new Date(expires).toISOString() } }
}

async function byCode(env: BillingEnv, code: string, now: number): Promise<Row | null> {
  if (!CODE.test(code)) return null
  return env.BILLING_DB!.prepare('SELECT * FROM connect_requests WHERE code = ? AND expires_ms > ?').bind(code, now).first<Row>()
}

/** GET /v1/connect/:code (signed in): what is asking to be connected. */
export async function readConnect(env: BillingEnv, code: string, now = Date.now()): Promise<Result> {
  if (!env.BILLING_DB) return { status: 503, body: { error: 'Not available' } }
  const r = await byCode(env, code, now)
  if (!r) return { status: 404, body: { error: 'This link has run out or was already used. Ask your AI to start again.' } }
  return { status: 200, body: { code: r.code, name: r.name, ais: JSON.parse(r.ais), publicKey: r.public_key, status: r.status, expiresAt: new Date(r.expires_ms).toISOString() } }
}

/** POST /v1/connect/:code { allow, sealed } (signed in): one answer only. */
export async function answerConnect(env: BillingEnv, code: string, body: unknown, now = Date.now()): Promise<Result> {
  if (!env.BILLING_DB) return { status: 503, body: { error: 'Not available' } }
  const b = (body ?? {}) as { allow?: unknown; sealed?: unknown }
  if (typeof b.allow !== 'boolean') return { status: 400, body: { error: 'allow must be true or false' } }
  const s = (b.sealed ?? {}) as Record<string, unknown>
  const part = (k: string, max: number) => typeof s[k] === 'string' && (s[k] as string).length <= max && B64URL.test(s[k] as string)
  if (b.allow && !(part('key', 87) && part('iv', 16) && part('data', 400))) return { status: 400, body: { error: 'sealed is required' } }
  const r = await byCode(env, code, now)
  if (!r) return { status: 404, body: { error: 'This link has run out or was already used. Ask your AI to start again.' } }
  const status = b.allow ? 'approved' : 'denied'
  const res = await env.BILLING_DB.prepare('UPDATE connect_requests SET status = ?, sealed = ?, expires_ms = ? WHERE code = ? AND status = ?')
    .bind(status, b.allow ? JSON.stringify({ key: s.key, iv: s.iv, data: s.data }) : null, now + 24 * 60 * 60_000, code, 'pending').run()
  if (!res.meta?.changes) return { status: 409, body: { error: 'This was already answered.' } }
  return { status: 200, body: { status } }
}

/** POST /v1/connect/pickup { secret }: the CLI checks for an answer. The key inside is locked; only that computer can open it. */
export async function pickupConnect(env: BillingEnv, body: unknown, now = Date.now()): Promise<Result> {
  if (!env.BILLING_DB) return { status: 503, body: { error: 'Not available' } }
  const secret = (body as { secret?: unknown } | null)?.secret
  if (typeof secret !== 'string' || !/^[0-9a-f]{64}$/.test(secret)) return { status: 400, body: { error: 'secret is required' } }
  const r = await env.BILLING_DB.prepare('SELECT * FROM connect_requests WHERE secret_hash = ? AND expires_ms > ?').bind(await hash(secret), now).first<Row>()
  if (!r) return { status: 200, body: { status: 'expired' } }
  return { status: 200, body: { status: r.status, ...(r.status === 'approved' && r.sealed ? { sealed: JSON.parse(r.sealed) } : {}) } }
}
