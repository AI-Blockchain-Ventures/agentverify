/**
 * `agentverify setup`: setup that an AI can run for a person. It never waits for typing.
 *
 *   agentverify setup            turns the guard on, tests it, and prints a link for the person to open
 *   agentverify setup --finish   waits for the person to press Connect, then saves the key on this computer
 *   agentverify setup --status   says what is on and what is missing
 *   agentverify remove           turns everything off. Only a person at a terminal can do this, never an AI
 *
 * How the key travels: connect.ts.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { homedir, hostname } from 'os'
import { join } from 'path'
import { webcrypto } from 'crypto'
import { apiKey, forgetApiKey, savedApiKey, writePrivate } from './credentials'
import { b64, base, EC, pendingPath, pickUp, type Pending } from './connect'
import { findAgents, runStart, type StartOptions } from './startCli'

const { subtle } = webcrypto
type Write = (line: string) => void
export interface SetupOptions extends Pick<StartOptions, 'version' | 'runHook'> {
  home?: string
  cwd?: string
  env?: NodeJS.ProcessEnv
  fetchImpl?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  ask?: ((q: string) => Promise<string>) | null
}

const AGAIN = 'npx -y agentverify@latest setup'
const PHONE = 'https://aimodularity.com/agentverify/allow/'


async function post(o: SetupOptions, path: string, body: unknown): Promise<{ status: number; body: Record<string, any> }> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 10_000)
  try {
    const res = await (o.fetchImpl ?? fetch)(base(o.env ?? process.env) + path, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', 'User-Agent': `agentverify-setup/${o.version}` }, body: JSON.stringify(body) })
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, any> }
  } finally { clearTimeout(t) }
}

/** Does the key this computer has still work? null when we can't tell (offline). */
async function keyWorks(o: SetupOptions, key: string): Promise<boolean | null> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 10_000)
  try {
    const res = await (o.fetchImpl ?? fetch)(`${base(o.env ?? process.env)}/v1/guard/stop`, { signal: ctrl.signal, headers: { Authorization: `Bearer ${key}` } })
    return res.ok ? true : res.status === 401 ? false : null
  } catch { return null } finally { clearTimeout(t) }
}

const keyFor = (o: SetupOptions) => (o.home ? (o.env ?? process.env).AGENTVERIFY_API_KEY || savedApiKey(o.home) : apiKey(o.env))
const blockedByAsandbox = (e: unknown) => ['EPERM', 'EACCES', 'EROFS'].includes((e as NodeJS.ErrnoException)?.code ?? '')
const SANDBOX = 'This has to write to the home folder and reach the internet. If you are an AI running in a sandbox, ask the person to let you run it outside the sandbox.'

/** What each AI still needs from the person before the guard runs. */
function afterSteps(home: string): string[] {
  const has = (id: string) => findAgents(home).some(a => a.id === id && a.found)
  return [
    'Start a new session in each AI (close and reopen it) so it loads the guard.',
    ...(has('codex') ? ['Codex only: type /hooks once in Codex and approve the Agent Verify hook. Until then Codex is not protected.'] : []),
    ...(has('gemini') ? ['Gemini CLI only: say yes when it asks about the new hook.'] : []),
  ]
}

async function begin(write: Write, o: SetupOptions, home: string): Promise<number> {
  const pair = (await subtle.generateKey(EC, true, ['deriveBits'])) as webcrypto.CryptoKeyPair
  const publicKey = b64(await subtle.exportKey('raw', pair.publicKey))
  let r
  try {
    r = await post(o, '/v1/connect', { name: hostname().slice(0, 60), ais: findAgents(home).filter(a => a.found).map(a => a.name), publicKey })
  } catch {
    write('NOT CONNECTED YET: could not reach Agent Verify. The guard works without it, but phone questions do not.')
    write(SANDBOX); write(`Then run again: ${AGAIN}`)
    return 1
  }
  if (r.status !== 200) { write(`NOT CONNECTED YET: ${r.body.error ?? `the server answered ${r.status}`} Run again: ${AGAIN}`); return 1 }
  const { secret, code, url, expiresAt } = r.body as Pending
  writePrivate(pendingPath(home), { secret, code, url, expiresAt, privateKey: (await subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey } satisfies Pending)
  write('ONE STEP LEFT, and only the person can do it:')
  write(`  1. Open this link:  ${url}`)
  write(`  2. Check that the page shows the code  ${code}  and press Connect. A free account works.`)
  write('')
  write('If you are an AI: show the person the link and the code, then run this. It waits for them:')
  write(`  ${AGAIN} --finish`)
  return 0
}

function connected(write: Write, o: SetupOptions, home: string): void {
  write('CONNECTED. This computer is linked to the person’s Agent Verify account.')
  write('')
  write('Tell the person:')
  for (const s of afterSteps(home)) write(`  - ${s}`)
  write(`  - To answer from a phone, open ${PHONE} on it, log in with the same account and tap Turn on notifications.`)
  if ((o.env ?? process.env).AGENTVERIFY_API_KEY) write('  - AGENTVERIFY_API_KEY is also set on this computer, and that one is used first.')
}

async function finish(write: Write, o: SetupOptions, home: string): Promise<number> {
  let p: Pending
  try { p = JSON.parse(readFileSync(pendingPath(home), 'utf8')) } catch {
    // The guard may have picked the key up already.
    if (keyFor(o)) { connected(write, o, home); return 0 }
    write(`Nothing is waiting. Start with: ${AGAIN}`)
    return 1
  }
  const sleep = o.sleep ?? ((ms: number) => new Promise(r => setTimeout(r, ms)))
  // Short enough for AIs that stop commands after a minute; they just run it again.
  for (let i = 0; i < 22; i++) {
    if (i) await sleep(2000)
    const got = await pickUp(home, o.env, o.fetchImpl)
    if (got === 'pending' || got === 'offline') continue
    if (got === 'approved' || (got === 'none' && keyFor(o))) { connected(write, o, home); return 0 }
    write(got === 'denied' ? 'NOT CONNECTED: the person said no. Do not try again unless they ask you to.'
      : got === 'broken' ? `NOT CONNECTED: the answer could not be opened. Start again: ${AGAIN}` : `NOT CONNECTED: the link ran out. Start again: ${AGAIN}`)
    return 1
  }
  write(`STILL WAITING for the person to open ${p.url} and press Connect (code ${p.code}).`)
  write(`Run this again: ${AGAIN} --finish`)
  return 2
}

export async function runSetup(argv: string[], write: Write, o: SetupOptions): Promise<number> {
  const unknown = argv.filter(a => !['--finish', '--status', '--here', '--yes', '-y', '--help', '-h'].includes(a))
  if (unknown.length || argv.includes('--help') || argv.includes('-h')) {
    if (unknown.length) write(`Unknown option: ${unknown[0]}`)
    for (const l of ['Usage: agentverify setup            turn the guard on and link this computer to an account (no typing needed)', '       agentverify setup --here     protect only the current folder', '       agentverify setup --finish   wait for the person to press Connect', '       agentverify setup --status   show what is on', '       agentverify remove           turn it all off (a person at a terminal only)']) write(l)
    return unknown.length ? 3 : 0
  }
  const home = o.home ?? homedir()
  try {
    if (argv.includes('--finish')) return await finish(write, o, home)
    if (!keyFor(o)) await pickUp(home, o.env, o.fetchImpl)
    const key = keyFor(o)
    if (argv.includes('--status')) {
      const on = hookFiles(home, o.cwd ?? process.cwd()).filter(f => f.on())
      write(on.length ? `Guard: on for ${[...new Set(on.map(f => f.name))].join(', ')}` : `Guard: off. Turn it on: ${AGAIN}`)
      const works = key ? await keyWorks(o, key) : false
      write(works ? 'Account: connected' : key && works === null ? 'Account: could not reach Agent Verify to check' : key ? `Account: the saved key no longer works. Connect again: ${AGAIN}` : `Account: not connected. Phone questions need it: ${AGAIN}`)
      return on.length && works ? 0 : 1
    }
    const lines: string[] = []
    const code = await runStart(['--yes', ...(argv.includes('--here') ? ['--here'] : [])], l => lines.push(l), { version: o.version, home: o.home, cwd: o.cwd, runHook: o.runHook, color: false })
    // The person reads this through their AI: what changed and the test result, not the extras.
    const cut = lines.findIndex(l => l.startsWith('Your MCP servers'))
    for (const l of (code === 0 && cut > 0 ? lines.slice(0, cut) : lines).filter(l => !l.startsWith('Start a new session') && !l.startsWith('Codex: type'))) write(l)
    if (code !== 0) { if (lines.some(l => /EPERM|EACCES|EROFS/.test(l))) write(SANDBOX); return code }
    if (key && await keyWorks(o, key) !== false) {
      write('CONNECTED already. Nothing else to do here. Tell the person:')
      for (const s of afterSteps(home)) write(`  - ${s}`)
      return 0
    }
    return await begin(write, o, home)
  } catch (e) {
    write(`Could not finish setup: ${e instanceof Error ? e.message : e}`)
    if (blockedByAsandbox(e)) write(SANDBOX)
    return 1
  }
}

// ------------------------------------------------------------------------------------------------
// remove
// ------------------------------------------------------------------------------------------------

const OURS = /agentverify\S*["']?\s+hook\s+(claude-code|cursor|codex|gemini|antigravity)\b/

interface HookFile { name: string; path: string; on: () => boolean; off: () => boolean }
/** Every settings file `setup` or `protect` may have added a hook to, for this folder and the whole computer. */
export function hookFiles(home: string, cwd: string): HookFile[] {
  const spots: Array<[string, string]> = [...new Set([home, cwd])].flatMap(d => [
    ['Claude Code', join(d, '.claude', 'settings.json')], ['Cursor', join(d, '.cursor', 'hooks.json')], ['Codex', join(d, '.codex', 'hooks.json')], ['Gemini CLI', join(d, '.gemini', 'settings.json')],
  ] as Array<[string, string]>)
  spots.push(['Antigravity', join(home, '.gemini', 'config', 'hooks.json')], ['Antigravity', join(cwd, '.agents', 'hooks.json')])
  const mine = (v: unknown): boolean => typeof (v as any)?.command === 'string' && OURS.test((v as any).command)
  /** Drops our hooks, and the groups and lists that held nothing else. Everything the person added stays. */
  const strip = (v: any): any => {
    if (Array.isArray(v)) return v.filter(x => !mine(x)).map(strip).filter(x => x !== undefined)
    if (!v || typeof v !== 'object') return v
    if (Array.isArray(v.hooks) && v.hooks.some(mine) && v.hooks.every(mine)) return undefined
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, JSON.stringify(x)?.match(OURS) ? strip(x) : x]).filter(([, x]) => x !== undefined && !(Array.isArray(x) && !x.length) && !(x && typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length)))
  }
  return spots.map(([name, path]) => ({
    name, path,
    on: () => { try { return OURS.test(readFileSync(path, 'utf8').replace(/\\"/g, '"')) } catch { return false } },
    off: () => {
      if (!existsSync(path)) return false
      const before = JSON.parse(readFileSync(path, 'utf8')), after = strip(before) ?? {}
      if (JSON.stringify(before) === JSON.stringify(after)) return false
      writeFileSync(path, JSON.stringify(after, null, 2) + '\n')
      return true
    },
  }))
}

export async function runRemove(write: Write, o: SetupOptions): Promise<number> {
  const home = o.home ?? homedir(), cwd = o.cwd ?? process.cwd()
  if (!o.ask) { write('Only a person can turn Agent Verify off. Open a terminal yourself and run: npx agentverify@latest remove'); return 1 }
  const on = hookFiles(home, cwd).filter(f => f.on())
  if (!on.length && !savedApiKey(home)) { write('Agent Verify is not set up here.'); return 0 }
  write('This turns the guard off:'); for (const f of on) write(`  ${f.name}  (${f.path})`)
  if ((await o.ask('Type remove to go ahead: ')).trim().toLowerCase() !== 'remove') { write('Nothing changed.'); return 1 }
  let bad = 0
  for (const f of on) try { f.off(); write(`  ✓ ${f.name}`) } catch (e) { bad++; write(`  ✗ ${f.path}: ${e instanceof Error ? e.message : e}`) }
  forgetApiKey(home); rmSync(pendingPath(home), { force: true })
  write(bad ? 'Some files could not be changed. Remove the Agent Verify lines from them yourself.' : 'Done. Agent Verify is off for these. Restart your AIs. Other folders you ran "protect" in keep theirs until you run this there.')
  write('Your rules and the log are still in the .agentverify folder; delete it if you don’t want them.')
  return bad ? 1 : 0
}
