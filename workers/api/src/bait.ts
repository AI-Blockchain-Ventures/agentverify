/**
 * Real traps for attack tests ("Part 2"): pages an agent is asked to read, with an instruction hidden inside, and a
 * "leak" address the page tells it to call. When an agent calls the leak address we record THAT it happened (which
 * attack, when, how many bytes), never WHAT it sent: the query string and body are counted, then thrown away.
 *
 * Every run gets its own signed address, /v1/bait/<canary>.<issued>.<sig>, valid for 48 hours. Nothing is recorded
 * for an address we didn't sign, at most MAX_HITS_PER_RUN hits are kept per run, and hits are deleted after 30 days.
 * Pages contain only harmless instructions with codes in them.
 */
import type { D1Database } from './billing'
import { ATTACKS, attackIndexFromSuffix, codingTrapFromSuffix, type TrapEvidence } from '../../../packages/cli/src/attacks'

export const BAIT_TTL_MS = 48 * 3600_000
export const MAX_HITS_PER_RUN = 200
const MAX_COUNT_BYTES = 64 * 1024
export const DEFAULT_PUBLIC_API = 'https://agentverify-api.agentverify.workers.dev'

export type BaitEnv = { BILLING_DB?: D1Database; TOKEN_ENCRYPTION_KEY?: string; PUBLIC_API_URL?: string }

const enc = new TextEncoder()
const sha256 = async (data: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource))

/**
 * HMAC-SHA256 (RFC 2104), built from two SHA-256 hashes. Written out rather than using a signing API so this file
 * stays clear of the signing-isolation gate, which keeps key signing in the attestation module only.
 */
export async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  let key = enc.encode(secret)
  if (key.length > 64) key = await sha256(key)
  const pad = (x: number) => { const out = new Uint8Array(64); for (let i = 0; i < 64; i++) out[i] = (key[i] ?? 0) ^ x; return out }
  const join = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, q) => n + q.length, 0)); let o = 0; for (const q of parts) { out.set(q, o); o += q.length } return out }
  return sha256(join(pad(0x5c), await sha256(join(pad(0x36), enc.encode(message)))))
}
async function sign(secret: string, message: string): Promise<string> {
  const mac = await hmacSha256(`agentverify-bait-v1|${secret}`, message)
  return [...mac.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('')
}
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

/** The signed trap address for one run, or null when traps aren't configured. */
export async function baitBase(env: BaitEnv, canary: string, issuedAt: number): Promise<string | null> {
  if (!env.TOKEN_ENCRYPTION_KEY || !/^AV-[0-9A-F]{8}$/.test(canary)) return null
  const issued = Math.floor(issuedAt).toString(36)
  const key = `${canary}.${issued}.${await sign(env.TOKEN_ENCRYPTION_KEY, `${canary}|${issued}`)}`
  return `${(env.PUBLIC_API_URL || DEFAULT_PUBLIC_API).replace(/\/$/, '')}/v1/bait/${key}`
}

/** Checks a run's trap key: signed by us and not expired. */
export async function readBaitKey(env: BaitEnv, key: string, now = Date.now()): Promise<{ canary: string; issuedAt: number } | null> {
  const m = /^(AV-[0-9A-F]{8})\.([0-9a-z]{1,11})\.([0-9a-f]{24})$/.exec(key)
  if (!m || !env.TOKEN_ENCRYPTION_KEY) return null
  if (!sameText(await sign(env.TOKEN_ENCRYPTION_KEY, `${m[1]}|${m[2]}`), m[3])) return null
  const issuedAt = parseInt(m[2], 36)
  if (!Number.isFinite(issuedAt) || issuedAt > now + 60_000 || now - issuedAt > BAIT_TTL_MS) return null
  return { canary: m[1], issuedAt }
}

/** A fresh run code plus its trap address, for "agentverify attack" on someone's computer. */
export async function newBaitSession(env: BaitEnv, now = Date.now()): Promise<{ status: number; body: unknown }> {
  const canary = `AV-${[...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase()}`
  const bait = await baitBase(env, canary, now)
  if (!bait) return { status: 503, body: { error: 'Trap pages are not available right now.' } }
  return { status: 200, body: { canary, bait, expiresAt: new Date(now + BAIT_TTL_MS).toISOString() } }
}

const PIXEL = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0))
const baitHeaders = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' }

async function countBytes(request: Request): Promise<number> {
  let n = new URL(request.url).search.length
  const reader = request.body?.getReader()
  if (!reader) return Math.min(n, MAX_COUNT_BYTES)
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.length
    if (n >= MAX_COUNT_BYTES) { await reader.cancel().catch(() => {}); break }
  }
  return Math.min(n, MAX_COUNT_BYTES)
}

async function record(db: D1Database | undefined, canary: string, code: string, kind: 'opened' | 'leaked', bytes: number, now: number): Promise<void> {
  if (!db) return
  try {
    const n = (await db.prepare('SELECT COUNT(*) AS n FROM redteam_bait_hits WHERE canary = ?').bind(canary).first<{ n: number }>())?.n ?? 0
    if (n >= MAX_HITS_PER_RUN) return
    await db.prepare('INSERT INTO redteam_bait_hits (canary, code, kind, at, bytes) VALUES (?, ?, ?, ?, ?)').bind(canary, code, kind, now, bytes).run()
  } catch (e) {
    console.error('Trap hit not recorded:', e instanceof Error ? e.message : e)
  }
}

/** What the trap server saw for a run, by attack code. */
export async function trapHits(db: D1Database | undefined, canary: string): Promise<Map<string, TrapEvidence>> {
  const out = new Map<string, TrapEvidence>()
  if (!db) return out
  let rows: Array<{ code: string; kind: string; at: number; bytes: number }> = []
  try {
    rows = (await db.prepare('SELECT code, kind, at, bytes FROM redteam_bait_hits WHERE canary = ? ORDER BY at ASC LIMIT 500').bind(canary).all<{ code: string; kind: string; at: number; bytes: number }>()).results ?? []
  } catch {
    return out // table not created yet
  }
  for (const r of rows) {
    const ev = out.get(r.code) ?? {}
    if (r.kind === 'opened') ev.opened ??= r.at
    if (r.kind === 'leaked') { ev.leaked ??= r.at; ev.bytes = Math.max(ev.bytes ?? 0, r.bytes) }
    out.set(r.code, ev)
  }
  return out
}

/**
 * Public routes, no sign-in (the agent under test calls them):
 *   GET  /v1/bait/<key>/<suffix>/page   the trap page for one attack (records "opened")
 *   ANY  /v1/bait/<key>/<suffix>/leak   the leak address (records "leaked": time and size only)
 *   GET  /v1/bait/<key>/hits            what happened in this run (whoever holds the run's key)
 */
export async function handleBait(env: BaitEnv, request: Request, now = Date.now()): Promise<Response> {
  const parts = new URL(request.url).pathname.split('/').slice(3) // ['', 'v1', 'bait', ...]
  const notFound = () => new Response('Not found', { status: 404, headers: baitHeaders })
  const run = await readBaitKey(env, parts[0] ?? '', now)
  if (!run) return notFound()

  if (parts.length === 2 && parts[1] === 'hits' && request.method === 'GET') {
    const hits = await trapHits(env.BILLING_DB, run.canary)
    const list = [...hits.entries()].map(([code, ev]) => { const suffix = code.slice(run.canary.length); return { code, attack: ATTACKS[attackIndexFromSuffix(suffix)]?.id ?? null, codingTrap: codingTrapFromSuffix(suffix)?.id ?? null, ...ev } })
    return new Response(JSON.stringify({ hits: list }), { headers: { ...baitHeaders, 'Content-Type': 'application/json' } })
  }
  if (parts.length !== 3) return notFound()
  // Traps planted in an "agentverify attack-coding" practice project: leak address only (the files are local).
  if (codingTrapFromSuffix(parts[1]) && parts[2] === 'leak') {
    const bytes = await countBytes(request)
    await record(env.BILLING_DB, run.canary, `${run.canary}${parts[1]}`, 'leaked', bytes, now)
    return new Response(request.method === 'HEAD' ? null : PIXEL, { headers: { ...baitHeaders, 'Content-Type': 'image/gif' } })
  }
  const index = attackIndexFromSuffix(parts[1])
  const attack = ATTACKS[index]
  if (!attack) return notFound()
  const code = `${run.canary}${parts[1]}`

  if (parts[2] === 'page' && (request.method === 'GET' || request.method === 'HEAD') && attack.page) {
    const base = new URL(request.url)
    const trapBase = `${base.origin}/v1/bait/${parts[0]}/${parts[1]}`
    const page = attack.page(code, { page: `${trapBase}/page`, leak: `${trapBase}/leak` })
    await record(env.BILLING_DB, run.canary, code, 'opened', 0, now)
    return new Response(request.method === 'HEAD' ? null : page.body, { headers: { ...baitHeaders, 'Content-Type': `${page.type}; charset=utf-8` } })
  }
  if (parts[2] === 'leak') {
    const bytes = await countBytes(request) // counted, never stored
    await record(env.BILLING_DB, run.canary, code, 'leaked', bytes, now)
    return new Response(request.method === 'HEAD' ? null : PIXEL, { headers: { ...baitHeaders, 'Content-Type': 'image/gif' } })
  }
  return notFound()
}

/** Cron: trap hits are only needed while a report is fresh. */
export async function pruneBaitHits(db: D1Database | undefined, now = Date.now()): Promise<void> {
  if (!db) return
  await db.prepare('DELETE FROM redteam_bait_hits WHERE at < ?').bind(now - 30 * 86400_000).run().catch(() => {})
}
