/**
 * `agentverify check-mcp` (also part of the setup guide): look at the MCP servers already set up for the AI tools on
 * this computer and flag the risky ones. Runs entirely offline: nothing is sent anywhere, and secret values are never
 * printed (only where they are).
 *
 * Checks, per server:
 *   - a key or token saved in plain text in the settings file;
 *   - a remote server reached over plain http (not https, not this computer);
 *   - access to a whole disk or home folder;
 *   - a package that isn't pinned to a version, so a new release runs automatically;
 *   - its rating in the Agent Verify MCP safety directory, with a link to the details.
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join, resolve } from 'node:path'
import { extractMcpServers } from './files'
import { MCP_INDEX, type McpRating } from './mcpIndex'

export const MCP_PAGE = 'https://aimodularity.com/agentverify/mcp/'

export interface FoundServer { client: string; configPath: string; name: string; def: Record<string, unknown> }
export interface McpIssue { level: 'high' | 'medium'; text: string; fix: string }
export interface ServerCheck extends FoundServer { pkg: string | null; issues: McpIssue[]; rating: McpRating | null; page: string | null }

/** Settings files of the AI tools that keep MCP servers, for this user and this folder. */
export function mcpConfigFiles(home = homedir(), cwd = process.cwd()): Array<{ client: string; path: string; format: 'json' | 'toml' }> {
  // APPDATA only when it belongs to this home folder (tests and other users' homes must not read yours).
  const appData = process.env.APPDATA && resolve(process.env.APPDATA).toLowerCase().startsWith(resolve(home).toLowerCase()) ? process.env.APPDATA : join(home, 'AppData', 'Roaming')
  const claudeDesktop = platform() === 'win32' ? join(appData, 'Claude', 'claude_desktop_config.json')
    : platform() === 'darwin' ? join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
      : join(home, '.config', 'Claude', 'claude_desktop_config.json')
  const list: Array<{ client: string; path: string; format: 'json' | 'toml' }> = [
    { client: 'Claude Code', path: join(home, '.claude.json'), format: 'json' },
    { client: 'Claude Code (this project)', path: join(cwd, '.mcp.json'), format: 'json' },
    { client: 'Claude Desktop', path: claudeDesktop, format: 'json' },
    { client: 'Cursor', path: join(home, '.cursor', 'mcp.json'), format: 'json' },
    { client: 'Cursor (this project)', path: join(cwd, '.cursor', 'mcp.json'), format: 'json' },
    { client: 'Codex', path: join(home, '.codex', 'config.toml'), format: 'toml' },
    { client: 'Codex (this project)', path: join(cwd, '.codex', 'config.toml'), format: 'toml' },
    { client: 'Gemini CLI', path: join(home, '.gemini', 'settings.json'), format: 'json' },
    { client: 'Gemini CLI (this project)', path: join(cwd, '.gemini', 'settings.json'), format: 'json' },
    { client: 'Windsurf', path: join(home, '.codeium', 'windsurf', 'mcp_config.json'), format: 'json' },
    { client: 'VS Code (this project)', path: join(cwd, '.vscode', 'mcp.json'), format: 'json' },
  ]
  const seen = new Set<string>()
  return list.filter(f => { const k = resolve(f.path).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true })
}

/** Turns one TOML value (string, array of strings, inline table, number, boolean) into JSON. Enough for Codex's MCP settings. */
function tomlValue(raw: string): unknown {
  const s = raw.trim()
  const json = s
    .replace(/'([^'\n]*)'/g, (_m, v: string) => JSON.stringify(v))
    .replace(/([{,]\s*)"?([A-Za-z0-9_.-]+)"?\s*=/g, '$1"$2":')
  try { return JSON.parse(json) } catch { return undefined }
}

/** The [mcp_servers.<name>] tables of a Codex config.toml. */
export function codexMcpServers(raw: string): Record<string, Record<string, unknown>> {
  const servers: Record<string, Record<string, unknown>> = {}
  let current: Record<string, unknown> | null = null
  for (const line of raw.split(/\r?\n/)) {
    const t = line.replace(/\s+#.*$/, '').trim()
    if (!t || t.startsWith('#')) continue
    const header = t.match(/^\[\s*mcp_servers\.("([^"]+)"|[A-Za-z0-9_-]+)(\.(env|http_headers|headers))?\s*\]$/)
    if (header) {
      const name = header[2] ?? header[1]
      const server = (servers[name] ??= {})
      current = header[4] ? ((server[header[4]] ??= {}) as Record<string, unknown>) : server
      continue
    }
    if (t.startsWith('[')) { current = null; continue }
    const kv = t.match(/^("?)([A-Za-z0-9_-]+)\1\s*=\s*(.+)$/)
    if (current && kv) { const v = tomlValue(kv[3]); if (v !== undefined) current[kv[2]] = v }
  }
  return servers
}

/** Every MCP server set up on this computer (and in this folder). Files that can't be read are skipped. */
export function findMcpServers(home = homedir(), cwd = process.cwd()): FoundServer[] {
  const out: FoundServer[] = []
  for (const f of mcpConfigFiles(home, cwd)) {
    if (!existsSync(f.path)) continue
    let raw: string
    try { raw = readFileSync(f.path, 'utf8') } catch { continue }
    const servers = f.format === 'toml' ? codexMcpServers(raw) : extractMcpServers(raw) ?? {}
    for (const [name, def] of Object.entries(servers)) {
      if (def && typeof def === 'object' && !Array.isArray(def)) out.push({ client: f.client, configPath: f.path, name, def: def as Record<string, unknown> })
    }
  }
  return out
}

const RUNNERS: Record<string, string[]> = { npx: [], bunx: [], uvx: [], 'pnpm': ['dlx'], 'yarn': ['dlx'], 'pipx': ['run'] }
const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
const base = (cmd: string) => cmd.replace(/\\/g, '/').split('/').pop()!.replace(/\.(cmd|exe|bat)$/i, '').toLowerCase()

/** The package a server runs through npx / bunx / uvx / pnpm dlx / pipx run, as written (with any version). */
export function packageSpec(def: Record<string, unknown>): string | null {
  let cmd = typeof def.command === 'string' ? def.command.trim() : ''
  let args = strings(def.args)
  if (cmd.includes(' ') && !args.length) { const parts = cmd.split(/\s+/); cmd = parts[0]; args = parts.slice(1) }
  if (base(cmd) === 'cmd' && /^\/c$/i.test(args[0] ?? '')) { cmd = args[1] ?? ''; args = args.slice(2) }
  const runner = RUNNERS[base(cmd)]
  if (!runner) return null
  let rest = args
  for (const word of runner) { if (rest[0] !== word) return null; rest = rest.slice(1) }
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]
    if (a === '-p' || a === '--package' || a === '--from') return rest[i + 1] ?? null
    if (a.startsWith('-')) continue
    return a
  }
  return null
}

/** "@scope/name@1.2.3" → name "@scope/name", version "1.2.3". uvx-style "name==1.2" too. */
export function splitSpec(spec: string): { name: string; version: string | null } {
  const eq = spec.match(/^([^=<>~!]+)==(.+)$/)
  if (eq) return { name: eq[1], version: eq[2] }
  const at = spec.lastIndexOf('@')
  if (at > 0) return { name: spec.slice(0, at), version: spec.slice(at + 1) || null }
  return { name: spec, version: null }
}

const SECRET_NAME = /(TOKEN|KEY|SECRET|PASSWORD|PASSWD|PAT|AUTH|CREDENTIAL|COOKIE|SESSION)/i
const SECRET_VALUE = /^(sk-|sk_|ghp_|gho_|ghu_|github_pat_|xox[abp]-|AKIA|AIza|hf_|npm_|glpat-|eyJ|Bearer\s+\S{12,})/
const isReference = (v: string) => /^\$\{|^\$[A-Za-z_]|^%[A-Za-z_]+%$|^<|^\{\{|^env:/i.test(v.trim())

/** Names of settings that hold a real key in plain text (never the values). */
export function plainSecrets(def: Record<string, unknown>): string[] {
  const found: string[] = []
  const look = (block: unknown, where: string) => {
    if (!block || typeof block !== 'object' || Array.isArray(block)) return
    for (const [k, v] of Object.entries(block as Record<string, unknown>)) {
      if (typeof v !== 'string' || v.trim().length < 8) continue
      const value = v.replace(/^Bearer\s+/i, '')
      if (isReference(value)) continue
      if (SECRET_NAME.test(k) || SECRET_VALUE.test(v)) found.push(`${where}${k}`)
    }
  }
  look(def.env, '')
  look(def.headers, 'header ')
  look(def.http_headers, 'header ')
  for (const a of strings(def.args)) {
    const flag = a.match(/^--?([A-Za-z0-9_-]*(?:token|key|secret|password|auth)[A-Za-z0-9_-]*)=(.{8,})$/i)
    if (flag && !isReference(flag[2])) found.push(`--${flag[1].replace(/^-+/, '')}`)
    else if (SECRET_VALUE.test(a)) found.push('a command-line argument')
  }
  for (const key of ['url', 'serverUrl', 'httpUrl']) {
    const u = def[key]
    if (typeof u === 'string' && /[?&](api[_-]?key|key|token|access_token|secret)=[^&${]{8,}/i.test(u)) found.push('the address (?key=…)')
  }
  return [...new Set(found)]
}

const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|0\.0\.0\.0|[^.]+\.localhost)$/i

/** A folder argument that opens a whole disk or home folder. */
export function broadPath(def: Record<string, unknown>, home = homedir()): string | null {
  const h = resolve(home).replace(/\\/g, '/').replace(/\/$/, '').toLowerCase()
  for (const a of strings(def.args)) {
    if (a.startsWith('-') || a.includes('@')) continue
    const p = a.replace(/\\/g, '/').replace(/\/$/, '')
    const low = p.toLowerCase()
    if (p === '' && a.length) return a // "/"
    if (p === '~' || p === '$HOME' || p === '%USERPROFILE%' || /^[a-z]:$/i.test(p) || low === h || /^\/(users|home)$/i.test(p) || /^[a-z]:\/users$/i.test(p)) return a
  }
  return null
}

export function checkServer(s: FoundServer, home = homedir()): ServerCheck {
  const issues: McpIssue[] = []
  const secrets = plainSecrets(s.def)
  if (secrets.length) issues.push({ level: 'high', text: `has a key saved in plain text (${secrets.join(', ')}) in ${s.configPath}`, fix: 'Keep the key in an environment variable and point the setting at it (for example "${GITHUB_TOKEN}"), then change the key if this file was ever shared or committed.' })
  const url = ['url', 'serverUrl', 'httpUrl'].map(k => s.def[k]).find((v): v is string => typeof v === 'string')
  if (url) {
    try {
      const u = new URL(url)
      if (u.protocol === 'http:' && !LOCAL_HOST.test(u.hostname)) issues.push({ level: 'high', text: `talks to ${u.hostname} over plain http, so anyone on the network can read or change what it sends`, fix: 'Use the https:// address.' })
    } catch { /* not a URL */ }
  }
  const broad = broadPath(s.def, home)
  if (broad) issues.push({ level: 'high', text: `can reach everything in ${broad}`, fix: 'Give it only the project folders it needs.' })
  const spec = packageSpec(s.def)
  const { name, version } = spec ? splitSpec(spec) : { name: null, version: null }
  if (spec && (!version || version === 'latest')) issues.push({ level: 'medium', text: `isn't pinned to a version, so each new release of ${name} runs automatically`, fix: `Pin a version you have checked, for example ${name}@1.2.3.` })
  const known = name ? MCP_INDEX[name] : undefined
  if (known?.[1] === 'higher') issues.push({ level: 'high', text: 'can do a lot of damage if your agent is tricked (our scan rated it higher risk)', fix: 'Check what it can do on its page and keep Agent Guard on, which asks before risky MCP actions.' })
  return { ...s, pkg: name, issues, rating: known?.[1] ?? null, page: known ? `${MCP_PAGE}${known[0]}/` : null }
}

export function checkMcpServers(home = homedir(), cwd = process.cwd()): ServerCheck[] {
  return findMcpServers(home, cwd).map(s => checkServer(s, home))
}

export interface Paint { red: (s: string) => string; yellow: (s: string) => string; green: (s: string) => string; gray: (s: string) => string; bold: (s: string) => string }

/** Report lines. With `brief`, servers with nothing to say are counted, not listed. */
export function mcpReportLines(checks: ServerCheck[], p: Paint, brief = false): string[] {
  if (!checks.length) return [p.gray('No MCP servers are set up in Claude Code, Claude Desktop, Cursor, Codex, Gemini CLI, Windsurf or this folder.')]
  const lines: string[] = []
  const order = (c: ServerCheck) => c.issues.some(i => i.level === 'high') ? 0 : c.issues.length ? 1 : 2
  const sorted = [...checks].sort((a, b) => order(a) - order(b))
  let quiet = 0
  for (const c of sorted) {
    const where = p.gray(`(${c.client})`)
    if (!c.issues.length) {
      if (brief) { quiet++; continue }
      lines.push(`  ${p.green('✓')} ${c.name} ${where}${c.page ? p.gray(`  ${c.page}`) : ''}`)
      continue
    }
    const high = c.issues.some(i => i.level === 'high')
    lines.push(`  ${high ? p.red('!') : p.yellow('·')} ${p.bold(c.name)} ${where}`)
    for (const i of c.issues) lines.push(`      ${i.level === 'high' ? p.red(i.text) : p.yellow(i.text)}`, `      ${p.gray(`Fix: ${i.fix}`)}`)
    if (c.page) lines.push(`      ${p.gray(`Details: ${c.page}`)}`)
  }
  if (quiet) lines.push(`  ${p.green('✓')} ${quiet} other server${quiet === 1 ? '' : 's'}: nothing to fix`)
  return lines
}

export function mcpCheckHelp(): string[] {
  return [
    'agentverify check-mcp: find risky MCP servers in Claude Code, Claude Desktop, Cursor, Codex, Gemini CLI and Windsurf',
    '',
    'Usage: npx agentverify check-mcp [--json]',
    '',
    'Looks for keys saved in plain text, plain-http servers, access to a whole disk or home folder, and packages',
    'that update themselves. Runs on your computer only: nothing is sent anywhere and key values are never shown.',
    'Exit code: 0 nothing to fix, 1 something to fix, 3 bad usage.',
  ]
}

export function runMcpCheck(argv: string[], write: (line: string) => void, opts: { home?: string; cwd?: string; color?: boolean } = {}): number {
  if (argv.includes('--help') || argv.includes('-h')) { for (const l of mcpCheckHelp()) write(l); return 0 }
  const unknown = argv.filter(a => a !== '--json')
  if (unknown.length) { write(`Unknown option: ${unknown[0]}`); for (const l of mcpCheckHelp()) write(l); return 3 }
  const checks = checkMcpServers(opts.home ?? homedir(), opts.cwd ?? process.cwd())
  const toFix = checks.filter(c => c.issues.length).length
  if (argv.includes('--json')) {
    write(JSON.stringify({ servers: checks.map(c => ({ name: c.name, client: c.client, configPath: c.configPath, package: c.pkg, rating: c.rating, page: c.page, issues: c.issues })) }, null, 2))
    return toFix ? 1 : 0
  }
  const color = opts.color ?? (Boolean(process.stdout.isTTY) && !process.env.NO_COLOR)
  const paint = (code: string) => (s: string) => color ? `\u001b[${code}m${s}\u001b[0m` : s
  const p: Paint = { red: paint('31;1'), yellow: paint('33;1'), green: paint('32;1'), gray: paint('90'), bold: paint('1') }
  write('')
  write(p.bold(`MCP servers on this computer: ${checks.length}`) + (checks.length ? p.gray(` (${toFix} to fix)`) : ''))
  for (const l of mcpReportLines(checks, p)) write(l)
  write('')
  if (toFix) write(p.gray('Agent Guard also asks before MCP actions that delete, pay or send: npx agentverify'))
  return toFix ? 1 : 0
}
