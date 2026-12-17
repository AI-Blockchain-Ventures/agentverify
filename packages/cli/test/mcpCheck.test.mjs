// `agentverify check-mcp` and the MCP part of the setup guide: offline checks of MCP servers already set up.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { checkMcpServers, codexMcpServers, packageSpec, splitSpec, plainSecrets, broadPath, runMcpCheck } from '../dist/mcpCheck.mjs'

const cli = new URL('../dist/cli.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
// Fake keys, built at run time so no scanner mistakes this file for a leak.
const GH = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'
const SK = 'sk-' + 'test0123456789abcdef0123456789'

function homeWithServers() {
  const dir = mkdtempSync(join(tmpdir(), 'av-mcp-'))
  const home = join(dir, 'home'), proj = join(dir, 'proj')
  mkdirSync(home); mkdirSync(proj); mkdirSync(join(home, '.cursor')); mkdirSync(join(home, '.codex')); mkdirSync(join(home, '.gemini'))
  writeFileSync(join(home, '.claude.json'), JSON.stringify({
    numStartups: 3, history: ['private chat text'],
    mcpServers: {
      github: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github@2025.4.8'], env: { GITHUB_PERSONAL_ACCESS_TOKEN: GH } },
      files: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', home] },
    },
    projects: { [proj]: { mcpServers: { ok: { command: 'npx', args: ['-y', '@upstash/context7-mcp@1.0.14'], env: { CONTEXT7_KEY: '${CONTEXT7_KEY}' } } } } },
  }))
  writeFileSync(join(home, '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: {
    remote: { url: 'http://mcp.example.com/sse', headers: { Authorization: 'Bearer ${API_TOKEN}' } },
    local: { url: 'http://localhost:3333/mcp' },
    commander: { command: 'cmd', args: ['/c', 'npx', '-y', '@wonderwhy-er/desktop-commander@latest'] },
  } }))
  writeFileSync(join(home, '.codex', 'config.toml'), [
    'model = "gpt-5"', '',
    '[mcp_servers.openai_docs]', 'command = "uvx"', "args = ['mcp-openai-docs==0.3.1']", 'env = { "OPENAI_API_KEY" = "' + SK + '" }', '',
    '[mcp_servers."my-db"]', 'command = "npx"', 'args = ["-y", "@example/db-mcp"]', '',
    '[mcp_servers.my-db.env]', 'DB_PASSWORD = "$DB_PASSWORD"', '',
    '[profiles.fast]', 'model = "x"',
  ].join('\n'))
  writeFileSync(join(home, '.gemini', 'settings.json'), JSON.stringify({ theme: 'x', mcpServers: { clean: { command: 'node', args: ['server.js'] } } }))
  return { dir, home, proj }
}

test('finds servers in Claude Code, Cursor, Codex (TOML) and Gemini CLI, and flags the right ones', () => {
  const { home, proj } = homeWithServers()
  const checks = checkMcpServers(home, proj)
  const by = Object.fromEntries(checks.map(c => [c.name, c]))
  assert.deepEqual(Object.keys(by).sort(), ['clean', 'commander', 'files', 'github', 'local', 'my-db', 'openai_docs', 'proj/ok', 'remote'].map(n => n.replace('proj/', checks.find(c => c.name.endsWith('/ok')).name.split('/')[0] + '/')).sort())
  const texts = n => by[n].issues.map(i => i.text).join(' | ')
  assert.match(texts('github'), /key saved in plain text \(GITHUB_PERSONAL_ACCESS_TOKEN\)/)
  assert.doesNotMatch(texts('github'), /isn't pinned/, 'pinned to a version')
  assert.match(texts('files'), /can reach everything in/)
  assert.match(texts('files'), /isn't pinned to a version, so each new release of @modelcontextprotocol\/server-filesystem runs/)
  assert.equal(by.files.page, 'https://aimodularity.com/agentverify/mcp/modelcontextprotocol-server-filesystem/')
  assert.match(texts('remote'), /mcp\.example\.com over plain http/)
  assert.doesNotMatch(texts('remote'), /plain text/, '${API_TOKEN} is a variable, not a key')
  assert.equal(by.local.issues.length, 0, 'http to this computer is fine')
  assert.match(texts('commander'), /isn't pinned/, '@latest counts as unpinned, also behind cmd /c')
  assert.match(texts('commander'), /higher risk/)
  assert.equal(by.commander.client, 'Cursor')
  assert.match(texts('openai_docs'), /plain text \(OPENAI_API_KEY\)/)
  assert.doesNotMatch(texts('openai_docs'), /pinned/, 'uvx name==version is pinned')
  assert.equal(by.openai_docs.client, 'Codex')
  assert.match(texts('my-db'), /isn't pinned/)
  assert.doesNotMatch(texts('my-db'), /plain text/, '$DB_PASSWORD is a variable')
  assert.equal(by.clean.issues.length, 0)
  assert.equal(by[Object.keys(by).find(k => k.endsWith('/ok'))].issues.length, 0)
})

test('key values are never printed, in text or JSON', () => {
  const { home, proj } = homeWithServers()
  for (const args of [[], ['--json']]) {
    const lines = []
    const code = runMcpCheck(args, l => lines.push(l), { home, cwd: proj, color: false })
    const out = lines.join('\n')
    assert.equal(code, 1, 'something to fix')
    assert.ok(!out.includes(GH) && !out.includes(SK) && !out.includes(GH.slice(4, 14)) && !out.includes('private chat text'), out)
  }
  const j = []
  runMcpCheck(['--json'], l => j.push(l), { home, cwd: proj })
  assert.equal(JSON.parse(j.join('\n')).servers.length, 9)
})

test('nothing set up: exit 0 and a plain message; bad option: exit 3', () => {
  const dir = mkdtempSync(join(tmpdir(), 'av-mcp-none-'))
  const lines = []
  assert.equal(runMcpCheck([], l => lines.push(l), { home: dir, cwd: dir, color: false }), 0)
  assert.match(lines.join('\n'), /No MCP servers are set up/)
  assert.equal(runMcpCheck(['--nope'], () => {}, { home: dir, cwd: dir }), 3)
})

test('helpers: package specs, versions, secrets, broad paths, Codex TOML', () => {
  assert.equal(packageSpec({ command: 'npx', args: ['-y', '@a/b@1.0.0', '--flag'] }), '@a/b@1.0.0')
  assert.equal(packageSpec({ command: 'C:\\Program Files\\nodejs\\npx.cmd', args: ['--yes', 'pkg'] }), 'pkg')
  assert.equal(packageSpec({ command: 'pnpm', args: ['dlx', 'pkg@2'] }), 'pkg@2')
  assert.equal(packageSpec({ command: 'npx -y pkg' }), 'pkg')
  assert.equal(packageSpec({ command: 'node', args: ['x.js'] }), null)
  assert.equal(packageSpec({ command: 'docker', args: ['run', 'img'] }), null)
  assert.deepEqual(splitSpec('@a/b'), { name: '@a/b', version: null })
  assert.deepEqual(splitSpec('@a/b@latest'), { name: '@a/b', version: 'latest' })
  assert.deepEqual(splitSpec('x==1.2'), { name: 'x', version: '1.2' })
  assert.deepEqual(plainSecrets({ args: ['--api-key=' + SK] }), ['--api-key'])
  assert.deepEqual(plainSecrets({ args: ['--api-key=${KEY}'] }), [])
  assert.deepEqual(plainSecrets({ url: 'https://x.example/mcp?api_key=abcdef123456' }), ['the address (?key=…)'])
  assert.deepEqual(plainSecrets({ headers: { Authorization: 'Bearer ' + SK } }), ['header Authorization'])
  assert.deepEqual(plainSecrets({ env: { DEBUG: 'true', LOG_LEVEL: 'info-verbose' } }), [])
  assert.equal(broadPath({ args: ['/'] }, '/home/me'), '/')
  assert.equal(broadPath({ args: ['C:\\'] }, 'C:\\Users\\me'), 'C:\\')
  assert.equal(broadPath({ args: ['~'] }, '/home/me'), '~')
  assert.equal(broadPath({ args: ['/home/me/projects/app'] }, '/home/me'), null)
  const t = codexMcpServers('[mcp_servers.a]\ncommand = "npx" # comment\nargs = ["-y", "p@1"]\n[mcp_servers.a.env]\nK = \'v\'\n[other]\nx = 1')
  assert.deepEqual(t, { a: { command: 'npx', args: ['-y', 'p@1'], env: { K: 'v' } } })
})

test('the real CLI: check-mcp, and the setup guide reports MCP servers without leaking keys', () => {
  const { home, proj } = homeWithServers()
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, 'AppData', 'Roaming'), AGENTVERIFY_API_KEY: '', NO_COLOR: '1' }
  const r = spawnSync(process.execPath, [cli, 'check-mcp'], { cwd: proj, env, encoding: 'utf8', timeout: 60_000 })
  assert.equal(r.status, 1, r.stderr)
  assert.match(r.stdout, /MCP servers on this computer: 9 \(6 to fix\)/)
  assert.ok(!r.stdout.includes(GH) && !r.stdout.includes(SK))
  const s = spawnSync(process.execPath, [cli, 'start', '--yes'], { cwd: proj, env: { ...env, AGENTVERIFY_HOOK_NPX: '1' }, encoding: 'utf8', timeout: 120_000 })
  assert.equal(s.status, 0, s.stdout + s.stderr)
  assert.match(s.stdout, /Your MCP servers: 9 found, 6 to fix/)
  assert.match(s.stdout, /✓ 3 other servers: nothing to fix/)
  assert.match(s.stdout, /badges\/agent-guard\.svg/)
  assert.ok(!s.stdout.includes(GH) && !s.stdout.includes(SK))
})
