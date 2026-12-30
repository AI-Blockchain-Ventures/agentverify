/**
 * "Stop all AIs": one switch that makes every connected AI's guard block everything until a person turns it off.
 * The guard checks it before each action. Stopping also answers every waiting question with Block.
 *
 * Security: only a signed-in person can stop or resume, never an API key, because the agent can read the key.
 * A Team owner's stop covers the whole team, and only the owner can lift it.
 */
import type { BillingEnv, D1Database } from './billing'
import { policyOwnerFor } from './guardPolicy'

type Result = { status: number; body: unknown }
const SEEN_MS = 7 * 86400_000
const SEEN_AGAIN_MS = 10 * 60_000
const MAX_AIS = 50

/** The stop that applies to this account: its own, or its Team owner's. */
async function currentStop(db: D1Database, uid: string, owner: string): Promise<{ uid: string; stopped_ms: number } | null> {
  const rows = (await db.prepare('SELECT uid, stopped_ms FROM guard_stops WHERE uid = ? OR uid = ?').bind(uid, owner).all<{ uid: string; stopped_ms: number }>()).results ?? []
  return rows.find(r => r.uid !== uid) ?? rows[0] ?? null
}

export async function isStopped(env: BillingEnv, uid: string): Promise<boolean> {
  if (!env.BILLING_DB) return false
  return !!(await currentStop(env.BILLING_DB, uid, await policyOwnerFor(env, uid)))
}

/** Remembers that this AI's guard checked in. Never gets in the way of the answer. */
async function noteSeen(db: D1Database, uid: string, name: string | null, now: number): Promise<void> {
  const ai = (name ?? '').replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(0, 40)
  if (!ai) return
  try {
    await db.prepare(`INSERT INTO guard_seen (uid, ai, at_ms) SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM guard_seen WHERE uid = ? AND ai <> ?) < ${MAX_AIS}
      ON CONFLICT(uid, ai) DO UPDATE SET at_ms = excluded.at_ms WHERE guard_seen.at_ms < ?`).bind(uid, ai, now, uid, ai, now - SEEN_AGAIN_MS).run()
  } catch (e) { console.error('Could not note a guard check-in:', e instanceof Error ? e.message : e) }
}

/** GET /v1/guard/stop?ai=Codex with an API key: just the answer the guard needs. */
export async function stopForGuard(env: BillingEnv, uid: string, ai: string | null = null, now = Date.now()): Promise<Result> {
  if (!env.BILLING_DB) return { status: 503, body: { error: 'Not available' } }
  await noteSeen(env.BILLING_DB, uid, ai, now)
  return { status: 200, body: { stopped: await isStopped(env, uid) } }
}

/** GET /v1/guard/stop signed in: also who stopped it, and which AIs the switch reaches, so nobody trusts it for one that isn't connected. */
export async function stopForPerson(env: BillingEnv, uid: string, now = Date.now()): Promise<Result> {
  const db = env.BILLING_DB
  if (!db) return { status: 503, body: { error: 'Not available' } }
  const stop = await currentStop(db, uid, await policyOwnerFor(env, uid))
  const seen = (await db.prepare('SELECT ai FROM guard_seen WHERE uid = ? AND at_ms >= ? ORDER BY at_ms DESC').bind(uid, now - SEEN_MS).all<{ ai: string }>()).results ?? []
  return {
    status: 200,
    body: {
      stopped: !!stop,
      since: stop ? new Date(stop.stopped_ms).toISOString() : null,
      by: stop ? (stop.uid === uid ? 'you' : 'team-owner') : null,
      ais: seen.map(s => s.ai).slice(0, 8),
    },
  }
}

/** POST /v1/guard/stop { stopped }: signed-in people only (checked by the route). */
export async function setStop(env: BillingEnv, uid: string, body: unknown, now = Date.now()): Promise<Result> {
  const db = env.BILLING_DB
  if (!db) return { status: 503, body: { error: 'Not available' } }
  const stopped = (body as { stopped?: unknown } | null)?.stopped
  if (typeof stopped !== 'boolean') return { status: 400, body: { error: 'stopped must be true or false' } }
  await db.prepare('DELETE FROM guard_seen WHERE uid = ? AND at_ms < ?').bind(uid, now - SEEN_MS).run()
  if (stopped) {
    await db.prepare('INSERT INTO guard_stops (uid, stopped_ms) VALUES (?, ?) ON CONFLICT(uid) DO NOTHING').bind(uid, now).run()
    await db.prepare('UPDATE guard_approvals SET status = ?, decided_ms = ?, decided_by = ? WHERE status = ? AND (requester_uid = ? OR owner_uid = ?)').bind('denied', now, uid, 'pending', uid, uid).run()
  } else {
    await db.prepare('DELETE FROM guard_stops WHERE uid = ?').bind(uid).run()
  }
  return stopForPerson(env, uid, now)
}
