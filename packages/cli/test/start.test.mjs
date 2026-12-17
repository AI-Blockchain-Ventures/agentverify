// `npx agentverify` (no arguments) / `agentverify start`: the setup guide and self-test.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { runStart, findAgents, selfTest, SELF_TEST } from '../dist/startCli.mjs'

const cli = new URL('../dist/cli.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'av-start-'))
  const home = join(dir, 'home'), proj = join(dir, 'proj')
  mkdirSync(home); mkdirSync(proj)
  const env = { ...process.env, HOME: home, USERPROFILE: home, AGENTVERIFY_API_KEY: '', AGENTVERIFY_HOOK_NPX: '1' }
  const run = args => spawnSync(process.execPath, [cli, ...args], { cwd: proj, env, encoding: 'utf8', timeout: 120_000 })
  return { dir, home, proj, run }
}

test('start --yes: protects every project for each agent found, and the real self-test passes', () => {
  const { home, proj, run } = sandbox()
  mkdirSync(join(home, '.claude')); mkdirSync(join(home, '.cursor'))
  const r = run(['start', '--yes'])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /Found: Claude Code and Cursor/)
  assert.match(r.stdout, /✓ Read your \.env file.*Blocked/)
  assert.match(r.stdout, /✓ Upload your \.env to a website\s+Blocked/)
  assert.match(r.stdout, /✓ Install a package nobody checked\s+Asks you/)
  assert.match(r.stdout, /✓ Run your tests \(normal work\)\s+Allowed/)
  assert.match(r.stdout, /Agent Guard is on for every project on this computer/)
  assert.match(readFileSync(join(home, '.claude', 'settings.json'), 'utf8'), /hook claude-code/)
  assert.match(readFileSync(join(home, '.cursor', 'hooks.json'), 'utf8'), /hook cursor/)
  assert.ok(!existsSync(join(proj, '.claude')), 'nothing written to the current folder')
  assert.ok(!existsSync(join(home, '.agentverify', 'guard-log.jsonl')), 'the self-test leaves nothing in the guard log')
  const again = run(['start', '--yes'])
  assert.equal(again.status, 0)
  assert.match(again.stdout, /Already set up: Claude Code/, 'running it twice is safe')
  assert.equal((readFileSync(join(home, '.claude', 'settings.json'), 'utf8').match(/hook claude-code/g) ?? []).length, 1, 'no duplicate hooks')
})

test('start --here protects only this folder; --test changes nothing; nothing found sets up both', () => {
  const s = sandbox()
  const here = s.run(['start', '--here'])
  assert.equal(here.status, 0, here.stdout + here.stderr)
  assert.match(here.stdout, /No Claude Code, Cursor or Codex settings found yet/)
  assert.match(readFileSync(join(s.proj, '.claude', 'settings.json'), 'utf8'), /hook claude-code/)
  assert.ok(existsSync(join(s.proj, '.cursor', 'hooks.json')))
  assert.ok(!existsSync(join(s.home, '.claude')), 'the home folder is left alone')
  assert.match(here.stdout, /Agent Guard is on for this folder/)

  const t = sandbox()
  const only = t.run(['start', '--test'])
  assert.equal(only.status, 0)
  assert.match(only.stdout, /Agent Guard is working/)
  assert.deepEqual([readdirSync(t.home), readdirSync(t.proj)], [[], []], '--test writes nothing')
  assert.equal(t.run(['start', '--frob']).status, 3)
})

test('plain "agentverify" with no terminal (scripts, pipes) still prints help and changes nothing', () => {
  const s = sandbox()
  const r = s.run([])
  assert.equal(r.status, 0)
  assert.match(r.stdout, /Usage:/)
  assert.match(r.stdout, /agentverify\s+set up Agent Guard and test it/)
  assert.deepEqual(readdirSync(s.home), [])
})

test('asking: "2" means only this folder, Enter means every project', async () => {
  const s = sandbox()
  mkdirSync(join(s.home, '.claude'))
  const asked = []
  const lines = []
  const code = await runStart([], l => lines.push(l), { version: '2.5.0', home: s.home, cwd: s.proj, color: false, ask: async q => { asked.push(q); return '2' }, runHook: () => ({ stdout: '', status: 0 }) })
  assert.equal(asked.length, 1)
  assert.ok(existsSync(join(s.proj, '.claude', 'settings.json')))
  assert.equal(code, 1, 'a hook that allows everything fails the self-test')
  assert.match(lines.join('\n'), /did not behave as expected/)
  assert.match(lines.join('\n'), /✗ Read your \.env file.*Allowed\s+\(expected deny\)/)
})

test('agent detection and the self-test list', () => {
  const dir = mkdtempSync(join(tmpdir(), 'av-find-'))
  assert.deepEqual(findAgents(dir).map(a => a.found), [false, false, false, false, false])
  mkdirSync(join(dir, '.cursor'))
  assert.deepEqual(findAgents(dir).map(a => [a.id, a.found]), [['claude-code', false], ['cursor', true], ['codex', false], ['gemini', false], ['antigravity', false]])
  mkdirSync(join(dir, '.gemini'))
  assert.equal(findAgents(dir).find(a => a.id === 'gemini').found, false, 'an empty .gemini folder is not Gemini CLI')
  writeFileSync(join(dir, '.gemini', 'settings.json'), '{}')
  mkdirSync(join(dir, '.gemini', 'antigravity-cli'))
  assert.deepEqual(findAgents(dir).filter(a => a.found).map(a => a.id), ['cursor', 'gemini', 'antigravity'])
  assert.deepEqual(SELF_TEST.map(t => t.expect), ['deny', 'deny', 'deny', 'ask', 'allow'], 'three attacks, one risky step, one normal step')
  const crashed = selfTest(() => ({ stdout: '', status: 1 }))
  assert.equal(crashed.ok, false, 'a crashing hook is a failure, not "allowed"')
  assert.ok(crashed.rows.every(r => r.got === 'error'))
})
