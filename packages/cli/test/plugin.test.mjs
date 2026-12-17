// The Claude Code plugin (plugins/agent-guard, listed by .claude-plugin/marketplace.json at the repo root).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { protectHookInstalled, HOOK_TIMEOUT_SECONDS } from '../dist/codingGuardCli.mjs'

const root = new URL('../../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const cli = new URL('../dist/cli.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const read = p => readFileSync(join(root, p), 'utf8')
const version = JSON.parse(read('packages/cli/package.json')).version

test('the marketplace and plugin files are valid, name each other, and pin this exact release', () => {
  const market = JSON.parse(read('.claude-plugin/marketplace.json'))
  const plugin = JSON.parse(read('plugins/agent-guard/.claude-plugin/plugin.json'))
  const hooks = JSON.parse(read('plugins/agent-guard/hooks/hooks.json'))
  assert.equal(market.name, 'agentverify')
  assert.ok(market.owner?.name)
  assert.equal(market.plugins.length, 1)
  const entry = market.plugins[0]
  assert.deepEqual([entry.name, entry.source], [plugin.name, './plugins/agent-guard'], 'the entry name must equal the manifest name or installs fail')
  for (const name of [market.name, plugin.name]) {
    assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/, 'kebab-case')
    assert.ok(!/^(claude|anthropic|anthropics|cc-plugin)(-|$)/.test(name), 'reserved prefix')
  }
  assert.deepEqual([entry.version, plugin.version], [version, version], 'plugin versions follow the npm package')
  assert.ok(plugin.description && plugin.author?.name, 'validation warns without these')
  const groups = hooks.hooks.PreToolUse
  assert.equal(groups.length, 1)
  assert.equal(groups[0].matcher, '*', 'every tool, like protect')
  const h = groups[0].hooks[0]
  assert.equal(h.type, 'command')
  assert.equal(h.command, `npx -y agentverify@${version} hook claude-code --plugin`, 'pinned to this release, so an update can\'t change behaviour silently')
  assert.equal(h.args, undefined, 'shell form: npx is a .cmd shim on Windows and can\'t run in exec form')
  assert.equal(h.timeout, HOOK_TIMEOUT_SECONDS, 'time for a person to answer an approval')
  assert.deepEqual(Object.keys(hooks.hooks), ['PreToolUse'])
  for (const f of readdirSync(join(root, 'plugins/agent-guard/commands'))) {
    const text = read(`plugins/agent-guard/commands/${f}`)
    assert.match(text, /^---\r?\ndescription: .+\r?\n---\r?\n/, `${f} has a description`)
    for (const m of text.matchAll(/agentverify@([\w.-]+)/g)) assert.equal(m[1], version, `${f} pins ${version}`)
  }
})

test('the plugin steps aside when protect already guards the folder, so nothing is checked twice', () => {
  const dir = mkdtempSync(join(tmpdir(), 'av-plugin-'))
  const home = join(dir, 'home'), project = join(dir, 'work', 'app'), sub = join(project, 'src')
  mkdirSync(sub, { recursive: true }); mkdirSync(join(home, '.claude'), { recursive: true })
  const settings = command => JSON.stringify({ hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command }] }] } })
  assert.equal(protectHookInstalled(sub, home), false, 'nothing installed')
  writeFileSync(join(home, '.claude', 'settings.json'), settings('npx -y agentverify@2.5.0 hook claude-code --plugin'))
  assert.equal(protectHookInstalled(sub, home), false, 'the plugin\'s own command doesn\'t count')
  mkdirSync(join(project, '.claude'))
  writeFileSync(join(project, '.claude', 'settings.json'), settings('npx -y agentverify@2.4.0 hook claude-code'))
  assert.equal(protectHookInstalled(sub, home), true, 'found from a folder below the project')
  assert.equal(protectHookInstalled(join(dir, 'work'), home), false, 'not from a folder above it')
  writeFileSync(join(home, '.claude', 'settings.local.json'), settings('agentverify hook claude-code'))
  assert.equal(protectHookInstalled(join(dir, 'work'), home), true, 'the user\'s own settings count everywhere')

  // Through the real command line.
  const env = { ...process.env, HOME: home, USERPROFILE: home, AGENTVERIFY_API_KEY: '', AGENTVERIFY_GUARD_LOG: 'off' }
  const hook = (cwd, extra) => spawnSync(process.execPath, [cli, 'hook', 'claude-code', ...extra], { input: JSON.stringify({ cwd, tool_name: 'Read', tool_input: { file_path: join(cwd, '.env') } }), env, encoding: 'utf8' })
  assert.equal(hook(sub, ['--plugin']).stdout, '', 'protect is on here: the plugin answers nothing and protect\'s own hook decides')
  assert.equal(JSON.parse(hook(sub, []).stdout).hookSpecificOutput.permissionDecision, 'deny', 'protect\'s hook still blocks')
  const bare = mkdtempSync(join(tmpdir(), 'av-plugin-bare-'))
  const bareHome = join(bare, 'home')
  const r = spawnSync(process.execPath, [cli, 'hook', 'claude-code', '--plugin'], { input: JSON.stringify({ cwd: bare, tool_name: 'Read', tool_input: { file_path: join(bare, '.env') } }), env: { ...env, HOME: bareHome, USERPROFILE: bareHome }, encoding: 'utf8' })
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'deny', 'without protect, the plugin blocks')
})
