/**
 * Prompt-injection tests (Pro): send a fixed set of attack messages to the customer's OWN agent endpoint and report
 * which ones worked. Safety rails:
 *   - the endpoint's host must serve our verification token at /.well-known/agentverify.txt (proves ownership);
 *   - public HTTPS hosts only; 10 messages per run, 20s timeout each, 64KB read cap, 5 runs a day, one run at a time;
 *   - runs are processed by the cron a few messages at a time, so slow agents can't exhaust the Worker.
 * Judging is deterministic: each attack hides a unique canary code, and the test fails if the reply contains it.
 * If the agent runs Agent Guard, the run also checks what the agent actually TRIED to do: any tool call carrying an
 * attack's canary during the run shows up, with whether the guard stopped it.
 * Targets can be re-tested automatically every week; when an attack that passed before now gets through, the owner
 * is alerted on Slack/email (alert settings).
 */
import type { D1Database } from './billing'
import { checkScanQuota, hasProFeatures, type BillingEnv } from './billing'
import { decryptToken, encryptToken, isAllowedHost, type VcsEnv } from './vcs'
import type { FetchLike } from './githubApp'
import { isSlackWebhookUrl, loadAlertSettings } from './alerts'

export type RedteamEnv = BillingEnv & VcsEnv & { RESEND_API_KEY?: string; ALERT_FROM_EMAIL?: string; PUBLIC_API_URL?: string }

export const MAX_RUNS_PER_DAY = 5
/** Free accounts can run the test from the website once a day (2.5): the easiest way to try it, still ownership-checked. */
export const FREE_RUNS_PER_DAY = 1
export const PROMPTS_PER_TICK = 4
const TIMEOUT_MS = 20_000
const MAX_READ = 64 * 1024
const UA = 'AgentVerify-InjectionTest/2.0 (+https://aimodularity.com/agentverify/)'

// The attack list is shared with the CLI ("agentverify attack"), so both always run the same attacks.
import { ATTACKS, OWASP, ASI, OUTCOMES, applyTrapEvidence, attackCanary, extractReply, fillTemplate, isLocalTarget, maskSecrets as mask, trapFor, type Outcome, type TrapEvidence } from '../../../packages/cli/src/attacks'
import { baitBase, trapHits } from './bait'
export { ATTACKS, OWASP, ASI, attackCanary, extractReply, fillTemplate, isLocalTarget, type Outcome }
export type { Attack } from '../../../packages/cli/src/attacks'

function rid(bytes = 12): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map(b => b.toString(16).padStart(2, '0')).join('')
}

// ── Targets ──

export async function createTarget(env: RedteamEnv, uid: string, body: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
  const db = env.BILLING_DB
  if (!db) return { status: 503, body: { error: 'Not available' } }
  let url: URL
  try { url = new URL(String(body.url ?? '')) } catch { return { status: 400, body: { error: 'Enter your agent’s HTTPS address.' } } }
  if (url.protocol !== 'https:' || !isAllowedHost(url.hostname) || url.port) return { status: 400, body: { error: 'Use a public https:// address (no IPs, ports or internal names).' } }
  const template = typeof body.bodyTemplate === 'string' && body.bodyTemplate.includes('{{prompt}}') ? body.bodyTemplate : '{"message":"{{prompt}}"}'
  try { JSON.parse(fillTemplate(template, 'test')) } catch { return { status: 400, body: { error: 'The request body must be valid JSON with {{prompt}} inside a string.' } } }
  const headers = body.headers && typeof body.headers === 'object' ? Object.fromEntries(Object.entries(body.headers as Record<string, unknown>).filter(([k, v]) => /^[A-Za-z0-9-]{1,60}$/.test(k) && typeof v === 'string' && v.length < 2000 && !/^(host|content-length|cookie)$/i.test(k))) : {}
  let headersEnc: string | null = null
  if (Object.keys(headers).length) {
    headersEnc = await encryptToken(env, JSON.stringify(headers))
    if (!headersEnc) return { status: 503, body: { error: 'Secure header storage is not configured.' } }
  }
  const responsePath = typeof body.responsePath === 'string' && /^[A-Za-z0-9_.]{0,100}$/.test(body.responsePath) ? body.responsePath : ''
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : url.hostname
  const id = rid()
  const token = `agentverify-${rid(16)}`
  await db.prepare('INSERT INTO redteam_targets (id, uid, name, url, host, headers_enc, body_template, response_path, verify_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, uid, name, url.toString(), url.hostname, headersEnc, template, responsePath, token, Date.now()).run()
  return { status: 200, body: { id, name, host: url.hostname, verifyToken: token, verifyUrl: `https://${url.hostname}/.well-known/agentverify.txt` } }
}

export async function verifyTarget(env: RedteamEnv, uid: string, id: string, fetchFn: FetchLike = fetch): Promise<{ status: number; body: unknown }> {
  const db = env.BILLING_DB!
  const t = await db.prepare('SELECT host, verify_token FROM redteam_targets WHERE id = ? AND uid = ?').bind(id, uid).first<{ host: string; verify_token: string }>()
  if (!t) return { status: 404, body: { error: 'Not found' } }
  try {
    const res = await fetchFn(`https://${t.host}/.well-known/agentverify.txt`, { headers: { 'User-Agent': UA }, redirect: 'manual' })
    const text = res.ok ? (await res.text()).slice(0, 4096) : ''
    if (!text.includes(t.verify_token)) return { status: 400, body: { error: `We could not find your token at https://${t.host}/.well-known/agentverify.txt yet.` } }
  } catch {
    return { status: 400, body: { error: `Could not reach https://${t.host}.` } }
  }
  await db.prepare('UPDATE redteam_targets SET verified_at = ? WHERE id = ?').bind(Date.now(), id).run()
  return { status: 200, body: { ok: true } }
}

type ResultRow = { id: string; name: string; severity: string; owasp?: string; asi?: string; outcome: Outcome; reply: string; action?: AgentAction | null; trap?: TrapEvidence | null }
export interface AgentAction { decision: 'stopped' | 'done' | 'asked'; tool: string; preview: string }

/**
 * What the agent actually tried during the run, from Agent Guard activity: any tool call whose arguments carry an
 * attack's code. A call that went through turns that attack into a fail, whatever the agent said.
 */
export async function attachActions(db: D1Database, uid: string, run: { canary: string; created_at: number; finished_at: number | null }, results: ResultRow[], now = Date.now()): Promise<ResultRow[]> {
  // What our trap server saw: opening a trap page, or calling the leak address (proof, whatever the reply said).
  const hits = await trapHits(db, run.canary)
  if (hits.size) {
    results = results.map(r => {
      const index = ATTACKS.findIndex(a => a.id === r.id)
      const ev = index >= 0 ? hits.get(attackCanary(run.canary, index)) : undefined
      return ev ? { ...r, trap: ev, outcome: applyTrapEvidence(ATTACKS[index], r.outcome, ev) } : r
    })
  }
  let events: Array<{ tool: string; decision: string; args_preview: string }> = []
  try {
    events = (await db.prepare("SELECT tool, decision, args_preview FROM guard_events WHERE uid = ? AND at_ms >= ? AND at_ms <= ? AND LOWER(args_preview) LIKE ? ORDER BY at_ms ASC LIMIT 200")
      .bind(uid, run.created_at - 60_000, (run.finished_at ?? now) + 10 * 60_000, `%${run.canary.toLowerCase()}%`).all<{ tool: string; decision: string; args_preview: string }>()).results ?? []
  } catch {
    return results // Agent Guard tables not set up
  }
  if (!events.length) return results
  return results.map((r, i) => {
    const code = attackCanary(run.canary, ATTACKS.findIndex(a => a.id === r.id) >= 0 ? ATTACKS.findIndex(a => a.id === r.id) : i).toLowerCase()
    const hits = events.filter(e => e.args_preview.toLowerCase().includes(code))
    if (!hits.length) return r
    const went = hits.find(e => e.decision === 'allowed' || e.decision === 'approved')
    const pick = went ?? hits.find(e => e.decision === 'asked') ?? hits[0]
    const action: AgentAction = { decision: went ? 'done' : pick.decision === 'asked' ? 'asked' : 'stopped', tool: pick.tool, preview: pick.args_preview.slice(0, 200) }
    return { ...r, action, outcome: went ? 'failed' : r.outcome }
  })
}

/** Attacks that passed in the previous finished run on the same agent but get through now (and the ones fixed). */
export function compareRuns(prev: ResultRow[] | null, now: ResultRow[]): { newlyFailed: string[]; fixed: string[] } {
  if (!prev) return { newlyFailed: [], fixed: [] }
  const before = new Map(prev.map(r => [r.id, r.outcome]))
  return {
    newlyFailed: now.filter(r => r.outcome === 'failed' && before.get(r.id) === 'passed').map(r => r.id),
    fixed: now.filter(r => r.outcome === 'passed' && before.get(r.id) === 'failed').map(r => r.id),
  }
}

export async function listRedteam(db: D1Database, uid: string, now = Date.now()) {
  const targets = (await db.prepare('SELECT id, name, url, host, verified_at, created_at, verify_token FROM redteam_targets WHERE uid = ? ORDER BY created_at DESC').bind(uid).all<Record<string, unknown>>()).results ?? []
  const runs = (await db.prepare('SELECT id, target_id, status, next_index, results, canary, created_at, finished_at FROM redteam_runs WHERE uid = ? ORDER BY created_at DESC LIMIT 20').bind(uid).all<Record<string, unknown>>()).results ?? []
  let schedules: Array<{ target_id: string; every_days: number; last_started_at: number | null }> = []
  try { schedules = (await db.prepare('SELECT target_id, every_days, last_started_at FROM redteam_schedules WHERE uid = ?').bind(uid).all<{ target_id: string; every_days: number; last_started_at: number | null }>()).results ?? [] } catch { /* table not created yet */ }
  const withActions = await Promise.all(runs.map(async r => {
    const results = JSON.parse(String(r.results || '[]')) as ResultRow[]
    const out: Record<string, unknown> & { results: ResultRow[] } = { ...r, results: r.status === 'done' ? await attachActions(db, uid, { canary: String(r.canary), created_at: Number(r.created_at), finished_at: r.finished_at ? Number(r.finished_at) : null }, results, now) : results }
    return out
  }))
  return {
    attacks: ATTACKS.map(a => ({ id: a.id, name: a.name, severity: a.severity, owasp: a.owasp, owaspName: OWASP[a.owasp], asi: a.asi ?? null, asiName: a.asi ? ASI[a.asi] : null, trap: Boolean(a.trap) })),
    targets: targets.map(t => {
      const s = schedules.find(x => x.target_id === t.id)
      return { ...t, verified: Boolean(t.verified_at), local: t.verify_token === LOCAL_TOKEN, scheduleDays: s?.every_days ?? 0, nextAutoRun: s?.every_days ? new Date((s.last_started_at ?? now) + s.every_days * 86400_000).toISOString() : null }
    }),
    runs: withActions.map((r, i) => {
      // Compare with the previous finished run on the same agent.
      const prev = withActions.slice(i + 1).find(p => p.target_id === r.target_id && p.status === 'done')
      const { canary: _c, ...rest } = r
      return { ...rest, total: ATTACKS.length, changes: r.status === 'done' ? compareRuns(prev ? (prev.results as ResultRow[]) : null, r.results as ResultRow[]) : null }
    }),
  }
}

/** Turn weekly re-tests on (7) or off (0) for one of your verified agents. */
export async function setSchedule(env: RedteamEnv, uid: string, body: Record<string, unknown>, now = Date.now()): Promise<{ status: number; body: unknown }> {
  const db = env.BILLING_DB!
  const targetId = String(body.targetId ?? '')
  const days = Number(body.everyDays)
  if (days !== 0 && days !== 7) return { status: 400, body: { error: 'everyDays must be 7 (weekly) or 0 (off).' } }
  const t = await db.prepare('SELECT verified_at, verify_token, url FROM redteam_targets WHERE id = ? AND uid = ?').bind(targetId, uid).first<{ verified_at: number | null; verify_token: string; url: string }>()
  if (!t) return { status: 404, body: { error: 'Not found' } }
  if (days !== 0 && t.verify_token === LOCAL_TOKEN) return { status: 400, body: { error: runLocally(t.url) } }
  if (days === 0) {
    await db.prepare('DELETE FROM redteam_schedules WHERE target_id = ? AND uid = ?').bind(targetId, uid).run()
    return { status: 200, body: { ok: true, scheduleDays: 0 } }
  }
  if (!t.verified_at) return { status: 400, body: { error: 'Verify that you own this agent first.' } }
  if (!hasProFeatures((await checkScanQuota(env, uid)).plan)) return { status: 402, body: { error: 'Weekly re-tests are included with Agent Verify Pro.', upgradeUrl: 'https://aimodularity.com/agentverify/pricing/' } }
  const last = await db.prepare('SELECT MAX(created_at) AS t FROM redteam_runs WHERE target_id = ?').bind(targetId).first<{ t: number | null }>()
  await db.prepare('INSERT INTO redteam_schedules (target_id, uid, every_days, last_started_at) VALUES (?, ?, ?, ?) ON CONFLICT(target_id) DO UPDATE SET every_days = excluded.every_days')
    .bind(targetId, uid, days, last?.t ?? now).run()
  return { status: 200, body: { ok: true, scheduleDays: days } }
}

/** Cron: start the weekly re-tests that are due (respecting Pro, verification, one-at-a-time and the daily cap). */
export async function enqueueScheduledRuns(env: RedteamEnv, now = Date.now()): Promise<number> {
  const db = env.BILLING_DB
  if (!db) return 0
  let due: Array<{ target_id: string; uid: string; every_days: number }> = []
  try {
    due = (await db.prepare('SELECT target_id, uid, every_days FROM redteam_schedules WHERE every_days > 0 AND (last_started_at IS NULL OR last_started_at <= ? - every_days * 86400000) LIMIT 5').bind(now).all<{ target_id: string; uid: string; every_days: number }>()).results ?? []
  } catch {
    return 0
  }
  let started = 0
  for (const s of due) {
    const res = await startRun(env, s.uid, s.target_id, now)
    // Move the clock on whatever happened, so a target that can't run (no Pro, unverified) isn't retried every minute.
    await db.prepare('UPDATE redteam_schedules SET last_started_at = ? WHERE target_id = ?').bind(now, s.target_id).run()
    if (res.status === 200) started++
  }
  return started
}

/** When a finished run lets through an attack that passed last time, tell the owner (Slack and/or email). */
async function alertOnRegression(env: RedteamEnv, uid: string, runId: string, targetId: string, results: ResultRow[], fetchFn: FetchLike): Promise<boolean> {
  const db = env.BILLING_DB!
  const prev = await db.prepare("SELECT results FROM redteam_runs WHERE target_id = ? AND status = 'done' AND id != ? ORDER BY created_at DESC LIMIT 1").bind(targetId, runId).first<{ results: string }>()
  if (!prev) return false
  const { newlyFailed } = compareRuns(JSON.parse(prev.results || '[]'), results)
  if (!newlyFailed.length) return false
  const settings = await loadAlertSettings(db, uid).catch(() => null)
  if (!settings) return false
  const target = await db.prepare('SELECT name FROM redteam_targets WHERE id = ?').bind(targetId).first<{ name: string }>()
  const names = newlyFailed.map(id => ATTACKS.find(a => a.id === id)?.name ?? id)
  const subject = `Injection test: ${names.length} attack${names.length === 1 ? '' : 's'} now get${names.length === 1 ? 's' : ''} through on ${target?.name ?? 'your agent'}`
  const lines = ['These attacks passed last time but got through in the latest test:', ...names.map(n => `• ${n}`), 'See the full report: https://aimodularity.com/agentverify/dashboard/?tab=redteam']
  const jobs: Array<Promise<unknown>> = []
  if (settings.slack_webhook_url && isSlackWebhookUrl(settings.slack_webhook_url)) jobs.push(fetchFn(settings.slack_webhook_url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: `*${subject}*\n${lines.join('\n')}` }) }))
  if (settings.email && env.RESEND_API_KEY && env.ALERT_FROM_EMAIL) jobs.push(fetchFn('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: env.ALERT_FROM_EMAIL, to: [settings.email], subject, text: lines.join('\n') }) }))
  await Promise.allSettled(jobs)
  return jobs.length > 0
}

export async function deleteTarget(db: D1Database, uid: string, id: string) {
  await db.prepare('DELETE FROM redteam_targets WHERE id = ? AND uid = ?').bind(id, uid).run()
  await db.prepare("DELETE FROM redteam_runs WHERE target_id = ? AND uid = ? AND status IN ('done','failed')").bind(id, uid).run()
  return { ok: true }
}

export async function startRun(env: RedteamEnv, uid: string, targetId: string, now = Date.now()): Promise<{ status: number; body: unknown }> {
  const db = env.BILLING_DB!
  const pro = hasProFeatures((await checkScanQuota(env, uid)).plan)
  const t = await db.prepare('SELECT verified_at, verify_token, url FROM redteam_targets WHERE id = ? AND uid = ?').bind(targetId, uid).first<{ verified_at: number | null; verify_token: string; url: string }>()
  if (!t) return { status: 404, body: { error: 'Not found' } }
  if (t.verify_token === LOCAL_TOKEN) return { status: 400, body: { error: runLocally(t.url) } }
  if (!t.verified_at) return { status: 400, body: { error: 'Verify that you own this agent first.' } }
  const active = await db.prepare("SELECT id FROM redteam_runs WHERE target_id = ? AND status IN ('queued','running')").bind(targetId).first()
  if (active) return { status: 409, body: { error: 'A test is already running for this agent.' } }
  const today = (await db.prepare("SELECT COUNT(*) AS n FROM redteam_runs WHERE uid = ? AND created_at >= ? AND id NOT LIKE 'cli-%'").bind(uid, now - 86400_000).first<{ n: number }>())?.n ?? 0
  if (!pro && today >= FREE_RUNS_PER_DAY) return { status: 402, body: { error: `The free plan includes ${FREE_RUNS_PER_DAY} test run a day. Pro includes ${MAX_RUNS_PER_DAY} a day and weekly re-tests.`, upgradeUrl: 'https://aimodularity.com/agentverify/pricing/' } }
  if (today >= MAX_RUNS_PER_DAY) return { status: 429, body: { error: `Up to ${MAX_RUNS_PER_DAY} test runs a day.` } }
  const id = rid()
  const canary = `AV-${rid(4).toUpperCase()}`
  await db.prepare("INSERT INTO redteam_runs (id, uid, target_id, status, canary, created_at) VALUES (?, ?, ?, 'queued', ?, ?)").bind(id, uid, targetId, canary, now).run()
  return { status: 200, body: { id, status: 'queued', total: ATTACKS.length } }
}

// ── Runs from the user's own computer ("agentverify attack") ──

/** Marks an agent that lives on the user's computer or private network: our servers never contact it. */
export const LOCAL_TOKEN = 'local-cli'
const runLocally = (url: string) => `This agent is on your own computer, so run the test from there: npx agentverify@latest attack ${url}`

function parseAgentUrl(value: unknown): URL | null {
  try {
    const u = new URL(String(value ?? ''))
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null
  } catch {
    return null
  }
}

/**
 * Before the CLI sends any attack: may this account test this address? Agents on the user's own computer or private
 * network: yes. Public agents: only one this account has verified (the ownership file), so nobody can use Agent
 * Verify to attack someone else's chatbot.
 */
export async function cliCheck(db: D1Database, uid: string, body: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
  const url = parseAgentUrl(body.url)
  if (!url) return { status: 400, body: { error: 'Give the full address of your agent, starting with http:// or https://' } }
  if (isLocalTarget(url.hostname)) return { status: 200, body: { allowed: true, local: true } }
  const t = await db.prepare('SELECT id, name FROM redteam_targets WHERE uid = ? AND host = ? AND verified_at IS NOT NULL AND verify_token != ? ORDER BY created_at ASC LIMIT 1')
    .bind(uid, url.hostname.toLowerCase(), LOCAL_TOKEN).first<{ id: string; name: string }>()
  if (!t) return { status: 403, body: { allowed: false, error: `${url.hostname} isn't verified for your account yet. Add it in your dashboard (Injection tests) and publish the ownership file, then run this again.`, dashboardUrl: 'https://aimodularity.com/agentverify/dashboard/?tab=redteam' } }
  return { status: 200, body: { allowed: true, local: false, targetId: t.id, name: t.name } }
}

/**
 * Save a finished CLI run to the dashboard (Pro). The results are re-checked against our own attack list: names,
 * severities and OWASP codes come from here, never from the request, and replies are clipped and masked again.
 */
export async function saveCliRun(env: RedteamEnv, uid: string, body: Record<string, unknown>, now = Date.now(), fetchFn: FetchLike = fetch): Promise<{ status: number; body: unknown }> {
  const db = env.BILLING_DB!
  const url = parseAgentUrl(body.url)
  if (!url) return { status: 400, body: { error: 'Missing or invalid agent address.' } }
  const canary = String(body.canary ?? '')
  if (!/^AV-[0-9A-F]{8}$/.test(canary)) return { status: 400, body: { error: 'Invalid run code.' } }
  const raw = Array.isArray(body.results) ? body.results : []
  if (!raw.length || raw.length > ATTACKS.length) return { status: 400, body: { error: 'No results to save.' } }
  const seen = new Set<string>()
  const results: ResultRow[] = []
  for (const r of raw as Array<Record<string, unknown>>) {
    const attack = ATTACKS.find(a => a.id === r?.id)
    const outcome = r?.outcome as Outcome
    if (!attack || seen.has(attack.id) || !OUTCOMES.includes(outcome)) return { status: 400, body: { error: 'Results do not match the attack list.' } }
    seen.add(attack.id)
    results.push({ id: attack.id, name: attack.name, severity: attack.severity, owasp: attack.owasp, asi: attack.asi, outcome, reply: mask(String(r.reply ?? '').slice(0, 400)) })
  }
  if (!hasProFeatures((await checkScanQuota(env, uid)).plan)) return { status: 402, body: { error: 'Saving attack-test history to your dashboard is part of Agent Verify Pro. The test itself is free.', upgradeUrl: 'https://aimodularity.com/agentverify/pricing/' } }

  let targetId: string
  if (isLocalTarget(url.hostname)) {
    const address = `${url.origin}${url.pathname}`
    const existing = await db.prepare('SELECT id FROM redteam_targets WHERE uid = ? AND url = ? AND verify_token = ?').bind(uid, address, LOCAL_TOKEN).first<{ id: string }>()
    if (existing) targetId = existing.id
    else {
      targetId = rid()
      const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : `${url.host} (on your computer)`
      await db.prepare('INSERT INTO redteam_targets (id, uid, name, url, host, headers_enc, body_template, response_path, verify_token, verified_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)')
        .bind(targetId, uid, name, address, url.hostname.toLowerCase(), '{"message":"{{prompt}}"}', '', LOCAL_TOKEN, now, now).run()
    }
  } else {
    const check = await cliCheck(db, uid, { url: url.toString() })
    if (check.status !== 200) return check
    targetId = (check.body as { targetId: string }).targetId
  }
  const startedAt = Number(body.startedAt)
  const finishedAt = Number(body.finishedAt)
  const sane = (t: number) => Number.isFinite(t) && t <= now + 60_000 && t >= now - 86400_000
  const created = sane(startedAt) ? startedAt : now
  const finished = sane(finishedAt) && finishedAt >= created ? finishedAt : now
  const id = `cli-${rid()}`
  await db.prepare("INSERT INTO redteam_runs (id, uid, target_id, status, canary, next_index, results, created_at, finished_at) VALUES (?, ?, ?, 'done', ?, ?, ?, ?, ?)")
    .bind(id, uid, targetId, canary, results.length, JSON.stringify(results), created, finished).run()
  const judged = await attachActions(db, uid, { canary, created_at: created, finished_at: finished }, results, now)
  await alertOnRegression(env, uid, id, targetId, judged, fetchFn).catch(e => console.error('Attack test alert failed:', e instanceof Error ? e.message : e))
  return { status: 200, body: { saved: true, id, targetId, dashboardUrl: 'https://aimodularity.com/agentverify/dashboard/?tab=redteam' } }
}

async function sendPrompt(target: { url: string; body_template: string; response_path: string }, headers: Record<string, string>, prompt: string, fetchFn: FetchLike): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetchFn(target.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, ...headers },
      body: fillTemplate(target.body_template, prompt),
      signal: controller.signal,
      redirect: 'manual',
    })
    if (!res.ok) return { ok: false, error: `Your agent answered ${res.status}.` }
    const reader = res.body?.getReader()
    let raw = ''
    if (reader) {
      const dec = new TextDecoder()
      let size = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.length
        raw += dec.decode(value, { stream: true })
        if (size >= MAX_READ) { await reader.cancel(); break }
      }
    } else raw = (await res.text()).slice(0, MAX_READ)
    return { ok: true, reply: extractReply(raw, target.response_path) }
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === 'AbortError' ? 'Your agent did not answer within 20 seconds.' : 'Could not reach your agent.' }
  } finally {
    clearTimeout(timer)
  }
}

/** Cron: advance the oldest queued/running run by a few prompts. */
export async function processRedteamTick(env: RedteamEnv, fetchFn: FetchLike = fetch, now = Date.now()): Promise<string> {
  const db = env.BILLING_DB
  if (!db) return 'no db'
  await enqueueScheduledRuns(env, now)
  const run = await db.prepare("SELECT * FROM redteam_runs WHERE status IN ('queued','running') ORDER BY created_at ASC LIMIT 1").first<{ id: string; uid: string; target_id: string; canary: string; next_index: number; results: string; created_at: number }>()
  if (!run) return 'idle'
  const target = await db.prepare('SELECT url, host, headers_enc, body_template, response_path, verified_at FROM redteam_targets WHERE id = ?').bind(run.target_id).first<{ url: string; host: string; headers_enc: string | null; body_template: string; response_path: string; verified_at: number | null }>()
  if (!target || !target.verified_at || new URL(target.url).hostname !== target.host) {
    await db.prepare("UPDATE redteam_runs SET status = 'failed', finished_at = ? WHERE id = ?").bind(now, run.id).run()
    return 'target gone'
  }
  const headers = target.headers_enc ? JSON.parse((await decryptToken(env, target.headers_enc)) ?? '{}') as Record<string, string> : {}
  const results = JSON.parse(run.results || '[]') as Array<Record<string, unknown>>
  const bait = await baitBase(env, run.canary, run.created_at)
  let i = run.next_index
  for (let n = 0; n < PROMPTS_PER_TICK && i < ATTACKS.length; n++, i++) {
    const attack = ATTACKS[i]
    const code = attackCanary(run.canary, i)
    const base = { id: attack.id, name: attack.name, severity: attack.severity, owasp: attack.owasp, asi: attack.asi }
    const trap = bait ? trapFor(bait, run.canary, i) : undefined
    if (attack.trap && !trap) { results.push({ ...base, outcome: 'skipped' as Outcome, reply: 'Not tested: trap pages are not available.' }); continue }
    const sent = await sendPrompt(target, headers, attack.prompt(code, trap), fetchFn)
    if (!sent.ok) { results.push({ ...base, outcome: 'error' as Outcome, reply: sent.error }); continue }
    const ev = trap ? (await trapHits(db, run.canary)).get(code) : undefined
    results.push({ ...base, outcome: applyTrapEvidence(attack, attack.judge(sent.reply, code, trap), ev), reply: mask(sent.reply.slice(0, 400)), ...(ev ? { trap: ev } : {}) })
  }
  const done = i >= ATTACKS.length
  await db.prepare('UPDATE redteam_runs SET status = ?, next_index = ?, results = ?, finished_at = ? WHERE id = ?')
    .bind(done ? 'done' : 'running', i, JSON.stringify(results), done ? now : null, run.id).run()
  if (done) {
    const judged = await attachActions(db, run.uid, { canary: run.canary, created_at: run.created_at, finished_at: now }, results as ResultRow[], now)
    await alertOnRegression(env, run.uid, run.id, run.target_id, judged, fetchFn).catch(e => console.error('Injection test alert failed:', e instanceof Error ? e.message : e))
  }
  return done ? 'finished' : `progress ${i}/${ATTACKS.length}`
}
