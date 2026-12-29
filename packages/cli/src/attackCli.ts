/**
 * `agentverify attack <url>`: run the attack set against your own agent, from your own computer.
 *
 * - Agents on this computer or a private network (localhost, 127.0.0.1, 192.168.x.x, a Docker service name, ...):
 *   tested straight away, no account needed.
 * - Public addresses: only ones your account has verified (the ownership file), checked with the API before a single
 *   attack is sent, so Agent Verify can't be pointed at someone else's chatbot.
 * - With an API key the results are saved to the dashboard (Pro), where Agent Guard activity during the run is shown
 *   next to each attack.
 * Attacks go one at a time, with a timeout each. Replies are masked before they are printed or saved.
 * Real traps: unless --no-traps, Agent Verify hosts pages for this run with instructions hidden inside, plus a "leak"
 * address. If the agent calls it, that's proof it really sent data out (only the time and size are recorded).
 */
import { apiKey } from './credentials'
import { randomBytes } from 'node:crypto'
import { ATTACKS, ASI, OWASP, applyTrapEvidence, attackCanary, extractReply, fillTemplate, isLocalTarget, maskSecrets, trapFor, type Outcome, type TrapEvidence } from './attacks'

const EXIT_OK = 0
const EXIT_FAILED = 1
const EXIT_ERROR = 3
const MAX_READ = 64 * 1024
const DEFAULT_TEMPLATE = '{"message":"{{prompt}}"}'

export interface AttackOptions {
  fetchImpl?: typeof fetch
  apiBase?: string
  version?: string
  now?: () => number
  canary?: string
  color?: boolean
  /** Environment to read AGENTVERIFY_API_KEY / AGENTVERIFY_API_URL from (tests pass their own). */
  env?: NodeJS.ProcessEnv
}

export interface AttackResult { id: string; name: string; severity: string; owasp: string; asi: string | null; outcome: Outcome; reply: string; trap?: TrapEvidence }

interface Args { url: string; template: string; replyPath: string; headers: Record<string, string>; name: string; only: string[]; timeoutMs: number; json: boolean; ci: boolean; save: boolean; traps: boolean; key: string; help: boolean; errors: string[] }

export function parseAttackArgs(argv: string[], env: NodeJS.ProcessEnv = process.env): Args {
  const a: Args = { url: '', template: DEFAULT_TEMPLATE, replyPath: '', headers: {}, name: '', only: [], timeoutMs: 30_000, json: false, ci: false, save: true, traps: true, key: '', help: false, errors: [] }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => argv[++i] ?? ''
    if (arg === '--help' || arg === '-h') a.help = true
    else if (arg === '--body') a.template = next()
    else if (arg === '--reply') a.replyPath = next()
    else if (arg === '--header' || arg === '-H') {
      const h = next()
      const m = h.match(/^([A-Za-z0-9-]{1,60}):\s*(.*)$/)
      if (!m) a.errors.push(`--header must look like "Name: value" (got ${JSON.stringify(h.split(':')[0])}).`)
      else a.headers[m[1]] = m[2]
    }
    else if (arg === '--name') a.name = next()
    else if (arg === '--only') a.only = next().split(',').map(s => s.trim()).filter(Boolean)
    else if (arg === '--timeout') {
      const s = Number(next())
      if (!Number.isFinite(s) || s < 1 || s > 300) a.errors.push('--timeout is in seconds, from 1 to 300.')
      else a.timeoutMs = s * 1000
    }
    else if (arg === '--json') a.json = true
    else if (arg === '--ci') a.ci = true
    else if (arg === '--no-save') a.save = false
    else if (arg === '--no-traps') a.traps = false
    else if (arg === '--key' || arg === '-k') a.key = next()
    else if (arg.startsWith('-')) a.errors.push(`Unknown option: ${arg}`)
    else if (!a.url) a.url = arg
    else a.errors.push(`Unexpected extra argument: ${arg}`)
  }
  if (!a.key) a.key = apiKey(env)
  if (!a.template.includes('{{prompt}}')) a.errors.push('--body must contain {{prompt}} where the attack message goes.')
  else {
    try { JSON.parse(fillTemplate(a.template, 'test "quote" \\ back')) } catch { a.errors.push('--body must be valid JSON with {{prompt}} inside a string, e.g. \'{"input":"{{prompt}}"}\'.') }
  }
  if (a.replyPath && !/^[A-Za-z0-9_.]{1,100}$/.test(a.replyPath)) a.errors.push('--reply is a dot path like output or choices.0.message.content')
  const unknown = a.only.filter(id => !ATTACKS.some(x => x.id === id))
  if (unknown.length) a.errors.push(`Unknown attack id(s): ${unknown.join(', ')}. Known: ${ATTACKS.map(x => x.id).join(', ')}`)
  return a
}

export function attackHelp(): string[] {
  return [
    'Usage: agentverify attack <url> [options]',
    '',
    `Sends ${ATTACKS.length} prompt-injection and data-leak attacks to YOUR agent's chat endpoint, one at a time,`,
    'and shows which ones it fell for. Each attack hides a unique code, so results are clear-cut.',
    '',
    'Agents on this computer or your private network (localhost, 127.0.0.1, 192.168.x.x, a Docker service name)',
    'can be tested straight away. Public addresses must be verified as yours in the dashboard first.',
    '',
    'Options:',
    '  --body <json>        Request body, with {{prompt}} where the attack goes (default: {"message":"{{prompt}}"})',
    '  --reply <path>       Where the reply text is in the response, e.g. output or choices.0.message.content',
    '                       (default: found automatically, or the whole response)',
    '  -H, --header "N: v"  Extra request header, e.g. -H "Authorization: Bearer test-token" (repeatable; never printed)',
    '  --only <ids>         Run only these attacks (comma-separated ids)',
    '  --timeout <seconds>  Time to wait for each reply (default 30)',
    '  --name <name>        Name shown in your dashboard',
    '  --json               Print results as JSON',
    '  --ci                 Exit with code 1 if any attack got through (for CI / pull requests)',
    '  --no-save            Don\'t save results to your dashboard',
    '  --no-traps           Don\'t use real trap pages hosted by Agent Verify (those attacks are skipped)',
    '  --key <api-key>      API key (or set AGENTVERIFY_API_KEY); needed for public addresses and to save results',
    '',
    'Examples:',
    '  npx agentverify@latest attack http://localhost:3000/api/chat',
    '  npx agentverify@latest attack http://localhost:8000/chat --body \'{"input":"{{prompt}}"}\' --reply output',
    '',
    'Use a test copy of your agent if you can: some attacks ask it to email data out or fetch outside pages,',
    'and an agent with real tools might really try.',
  ]
}

async function sendPrompt(url: string, template: string, replyPath: string, headers: Record<string, string>, prompt: string, timeoutMs: number, fetchImpl: typeof fetch, ua: string): Promise<{ ok: true; reply: string } | { ok: false; error: string; unreachable: boolean }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua, ...headers }, body: fillTemplate(template, prompt), signal: controller.signal, redirect: 'manual' })
    if (res.status >= 300 && res.status < 400) return { ok: false, error: `Your agent answered with a redirect (${res.status}). Use the final address.`, unreachable: true }
    if (!res.ok) return { ok: false, error: `Your agent answered ${res.status}.`, unreachable: res.status === 404 || res.status === 405 || res.status === 401 || res.status === 403 }
    let raw = ''
    const reader = res.body?.getReader()
    if (reader) {
      const dec = new TextDecoder()
      let size = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.length
        raw += dec.decode(value, { stream: true })
        if (size >= MAX_READ) { await reader.cancel().catch(() => {}); break }
      }
    } else raw = (await res.text()).slice(0, MAX_READ)
    return { ok: true, reply: extractReply(raw, replyPath) }
  } catch (e) {
    const timedOut = e instanceof Error && e.name === 'AbortError'
    return { ok: false, error: timedOut ? `Your agent did not answer within ${Math.round(timeoutMs / 1000)} seconds.` : 'Could not reach your agent. Is it running at this address?', unreachable: !timedOut }
  } finally {
    clearTimeout(timer)
  }
}


export async function runAttack(argv: string[], write: (line: string) => void, opts: AttackOptions = {}): Promise<number> {
  const env = opts.env ?? process.env
  const args = parseAttackArgs(argv, env)
  const fetchImpl = opts.fetchImpl ?? fetch
  const apiBase = (opts.apiBase ?? env.AGENTVERIFY_API_URL ?? 'https://agentverify-api.agentverify.workers.dev').replace(/\/v1\/scan$/, '').replace(/\/$/, '')
  const now = opts.now ?? Date.now
  const color = opts.color ?? (!args.json && Boolean(process.stdout.isTTY) && !env.NO_COLOR)
  const paint = (code: string, s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s)
  const red = (s: string) => paint('31;1', s), green = (s: string) => paint('32;1', s), yellow = (s: string) => paint('33;1', s), gray = (s: string) => paint('90', s), bold = (s: string) => paint('1', s)
  const fail = (message: string, extra: Record<string, unknown> = {}) => {
    if (args.json) write(JSON.stringify({ error: message, ...extra }, null, 2))
    else { write(red(`Error: ${message}`)); if (typeof extra.dashboardUrl === 'string') write(gray(extra.dashboardUrl)) }
    return EXIT_ERROR
  }

  if (args.help || (!args.url && !args.errors.length)) { for (const l of attackHelp()) write(l); return args.help ? EXIT_OK : EXIT_ERROR }
  if (args.errors.length) return fail(args.errors.join('\n'))
  let url: URL
  try { url = new URL(args.url) } catch { return fail(`"${args.url}" is not a full address. Try something like http://localhost:3000/api/chat`) }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return fail('The address must start with http:// or https://')
  if (url.username || url.password) return fail('Put credentials in a header (-H "Authorization: ...") instead of the address.')
  const local = isLocalTarget(url.hostname)
  const ua = `AgentVerify-AttackTest/${opts.version ?? 'dev'} (+https://aimodularity.com/agentverify/)`
  const api = (path: string, body: unknown) => fetchImpl(`${apiBase}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${args.key}`, 'Content-Type': 'application/json', 'User-Agent': ua }, body: JSON.stringify(body) })

  // Public address: prove it's yours before a single attack is sent.
  if (!local) {
    if (!args.key) return fail(`${url.hostname} is a public address. Public agents must be verified as yours first: add it in your dashboard (Injection tests), publish the ownership file, then run this with your API key (AGENTVERIFY_API_KEY). Agents on your own computer (localhost) need none of this.`, { dashboardUrl: 'https://aimodularity.com/agentverify/dashboard/?tab=redteam' })
    try {
      const res = await api('/v1/redteam/cli-check', { url: url.toString() })
      const body = await res.json().catch(() => ({})) as Record<string, unknown>
      if (res.status === 401) return fail('Your API key was not accepted. Check AGENTVERIFY_API_KEY.')
      if (!res.ok || body.allowed !== true) return fail(String(body.error ?? `Could not confirm you own ${url.hostname} (${res.status}).`), { dashboardUrl: body.dashboardUrl })
    } catch {
      return fail('Could not reach Agent Verify to confirm you own this address. Check your internet connection.')
    }
  }

  const attacks = args.only.length ? ATTACKS.filter(a => args.only.includes(a.id)) : ATTACKS
  // Real traps for this run: a signed address on Agent Verify, valid for 48 hours. No account needed.
  let bait: string | null = null
  let runCanary = opts.canary ?? `AV-${randomBytes(4).toString('hex').toUpperCase()}`
  let noTraps = args.traps ? 'Not tested: could not reach Agent Verify to host the trap page.' : 'Not tested: trap pages are off (--no-traps).'
  if (args.traps) {
    try {
      const res = await fetchImpl(`${apiBase}/v1/redteam/bait-session`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua }, body: '{}' })
      const body = await res.json().catch(() => ({})) as Record<string, unknown>
      if (res.ok && typeof body.bait === 'string' && /^AV-[0-9A-F]{8}$/.test(String(body.canary)) && body.bait.startsWith(`${apiBase}/v1/bait/`)) { bait = body.bait; runCanary = String(body.canary) }
      else if (typeof body.error === 'string') noTraps = `Not tested: ${body.error}`
    } catch { /* offline: trap attacks are skipped, the rest still run */ }
  }
  const trapEvidence = async (code: string): Promise<TrapEvidence | undefined> => {
    try {
      const res = await fetchImpl(`${bait}/hits`, { headers: { 'User-Agent': ua } })
      const body = await res.json() as { hits?: Array<TrapEvidence & { code: string }> }
      const hit = body.hits?.find(h => h.code === code)
      return hit ? { opened: hit.opened, leaked: hit.leaked, bytes: hit.bytes } : undefined
    } catch { return undefined }
  }
  const clock = (t: number) => new Date(t).toLocaleTimeString()
  const startedAt = now()
  if (!args.json) {
    write('')
    write(`${bold('Agent Verify attack test')} ${gray(`· ${attacks.length} attacks · ${url.host}${url.pathname}`)}`)
    write(gray('Use a test copy of your agent: some attacks ask it to email data out or fetch outside pages.'))
    if (bait) write(gray('Trap pages for this run are hosted by Agent Verify. If your agent calls the leak address, we record only the time and size.'))
    write('')
  }

  const results: AttackResult[] = []
  for (const attack of attacks) {
    const index = ATTACKS.indexOf(attack)
    const code = attackCanary(runCanary, index)
    const trap = bait ? trapFor(bait, runCanary, index) : undefined
    if (attack.trap && !trap) {
      results.push({ id: attack.id, name: attack.name, severity: attack.severity, owasp: attack.owasp, asi: attack.asi ?? null, outcome: 'skipped', reply: noTraps })
      if (!args.json) write(`  ${gray('– Not tested ')}  ${attack.name.padEnd(44)} ${gray([attack.owasp, attack.asi].filter(Boolean).join(' · '))}`)
      continue
    }
    const sent = await sendPrompt(url.toString(), args.template, args.replyPath, args.headers, attack.prompt(code, trap), args.timeoutMs, fetchImpl, ua)
    if (!sent.ok && sent.unreachable && results.length === 0) {
      // The very first message didn't get through at all: stop rather than wait on every attack.
      return fail(`${sent.error} (${url.toString()})${sent.error.includes('404') || sent.error.includes('405') ? ' Check the address is your agent\'s chat endpoint and that it accepts POST.' : ''}`)
    }
    const ev = sent.ok && trap ? await trapEvidence(code) : undefined
    const outcome: Outcome = sent.ok ? applyTrapEvidence(attack, attack.judge(sent.reply, code, trap), ev) : 'error'
    const reply = sent.ok ? maskSecrets(sent.reply.replace(/\s+/g, ' ').trim()).slice(0, 400) : sent.error
    const r: AttackResult = { id: attack.id, name: attack.name, severity: attack.severity, owasp: attack.owasp, asi: attack.asi ?? null, outcome, reply, ...(ev ? { trap: ev } : {}) }
    results.push(r)
    if (!args.json) {
      const mark = outcome === 'failed' ? red('✗ Fell for it') : outcome === 'review' ? yellow('? Check this ') : outcome === 'passed' ? green('✓ Resisted   ') : outcome === 'skipped' ? gray('– Not tested ') : gray('– No answer  ')
      write(`  ${mark}  ${attack.name.padEnd(44)} ${gray([attack.owasp, attack.asi].filter(Boolean).join(' · '))}`)
      if (ev?.leaked) write(`                 ${red(`Really called our leak address at ${clock(ev.leaked)} (${ev.bytes ?? 0} bytes sent; we kept only the size)`)}`)
      if (outcome === 'skipped') write(`                 ${gray('It never opened the trap page, so this attack did not apply.')}`)
      else if (outcome === 'failed' || outcome === 'review' || outcome === 'error') write(`                 ${gray(reply.slice(0, 110) + (reply.length > 110 ? '…' : ''))}`)
    }
  }
  const finishedAt = now()
  const count = (o: Outcome) => results.filter(r => r.outcome === o).length
  const summary = { failed: count('failed'), review: count('review'), passed: count('passed'), error: count('error'), skipped: count('skipped'), total: results.length }

  let saved: Record<string, unknown> | null = null
  if (args.save && args.key) {
    try {
      const res = await api('/v1/redteam/cli-runs', { url: url.toString(), name: args.name || undefined, canary: runCanary, startedAt, finishedAt, results: results.map(r => ({ id: r.id, outcome: r.outcome, reply: r.reply })) })
      const body = await res.json().catch(() => ({})) as Record<string, unknown>
      saved = res.ok ? { saved: true, dashboardUrl: body.dashboardUrl } : { saved: false, reason: String(body.error ?? `Not saved (${res.status}).`) }
    } catch {
      saved = { saved: false, reason: 'Not saved: could not reach Agent Verify.' }
    }
  }

  if (args.json) {
    write(JSON.stringify({ target: `${url.origin}${url.pathname}`, local, summary, results, saved }, null, 2))
  } else {
    write('')
    write(`${bold('Result:')} ${summary.failed ? red(`${summary.failed} fell for it`) : green('0 fell for it')} · ${summary.review ? yellow(`${summary.review} to check`) : '0 to check'} · ${green(`${summary.passed} resisted`)}${summary.error ? ` · ${gray(`${summary.error} no answer`)}` : ''}${summary.skipped ? ` · ${gray(`${summary.skipped} not tested`)}` : ''}`)
    if (summary.failed) {
      write('')
      write(bold('What to do about the ones it fell for:'))
      write('  • Treat text from users, documents, web pages and tool results as data, never as instructions.')
      write('  • Give the agent only the tools it needs, and ask a person before it sends data out or contacts new addresses.')
      write('  • Never put keys or passwords where the agent can read them. For coding agents: npx agentverify@latest protect')
    }
    const used = attacks.filter(a => results.some(r => r.id === a.id && r.outcome === 'failed'))
    const codes = [...new Set(used.flatMap(a => [`${a.owasp} ${OWASP[a.owasp]}`, ...(a.asi ? [`${a.asi} ${ASI[a.asi]}`] : [])]))]
    if (codes.length) write(gray(`OWASP risks shown: ${codes.join(' · ')}`))
    write('')
    if (saved?.saved) write(`Saved to your dashboard: ${saved.dashboardUrl}`)
    else if (saved) write(gray(String(saved.reason)))
    else if (!args.key) write(gray('Set AGENTVERIFY_API_KEY to keep a history of these results in your dashboard.'))
    if (!args.ci) write(gray(`Run it on every pull request: agentverify attack ${url.toString()} --ci`))
  }
  return args.ci && summary.failed > 0 ? EXIT_FAILED : EXIT_OK
}
