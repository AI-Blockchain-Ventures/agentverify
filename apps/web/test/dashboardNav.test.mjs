// The simplified dashboard (2026-12): menu, old-address redirects, sub-tabs, and the Home checklists.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { transformSync } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const load = async rel => {
  const source = readFileSync(path.join(__dirname, '..', 'src', 'lib', rel), 'utf8')
  const { code } = transformSync(source, { loader: 'ts', format: 'esm', target: 'node20' })
  return import('data:text/javascript;base64,' + Buffer.from(code, 'utf8').toString('base64'))
}
const nav = await load('dashboardNav.ts')
const start = await load('startHere.ts')

// --- every page is still reachable from the menu, and nothing appears twice ---
const ALL = ['overview', 'agents', 'scan', 'ship', 'reports', 'checks', 'policies', 'workspace', 'billing', 'integrations', 'github', 'guard', 'redteam', 'profiles', 'api', 'connect', 'settings']
const menuIds = [...nav.NAV_SECTIONS.flatMap(s => s.items), ...nav.NAV_FOOTER].map(i => i.id)
assert.equal(new Set(menuIds).size, menuIds.length, 'no menu item appears twice')
assert.ok(menuIds.length <= 11, `the menu stays short (${menuIds.length} items)`)
const reachable = new Set([...menuIds, ...nav.SCAN_GROUP.map(i => i.id)])
for (const t of ALL) assert.ok(reachable.has(nav.resolveTab(t)), `page "${t}" must still be reachable (it resolves to "${nav.resolveTab(t)}")`)
assert.equal(nav.NAV_SECTIONS.find(s => s.label === 'Protect').items[0].id, 'guard', 'Agent Guard is the first item under Protect')

// --- old addresses keep working ---
assert.equal(nav.resolveTab('api'), 'connect', 'emails and the API say ?tab=api; it must open Connect')
assert.equal(nav.resolveTab('integrations'), 'connect')
for (const t of ['reports', 'checks', 'policies', 'agents', 'guard', 'github', 'workspace', 'billing', 'settings', 'redteam', 'profiles', 'scan', 'overview']) assert.equal(nav.resolveTab(t), t, `?tab=${t} still opens ${t}`)
assert.equal(nav.resolveTab('nonsense'), 'overview')
assert.equal(nav.resolveTab(null), 'overview')
assert.equal(nav.resolveTab('__proto__'), 'overview', 'odd values fall back to Home')

// --- the right menu item lights up ---
for (const t of ['scan', 'ship', 'reports', 'agents', 'checks', 'policies']) assert.equal(nav.menuItemFor(t), 'scan', `${t} lives under "Scan an agent"`)
assert.equal(nav.menuItemFor('api'), 'connect')
assert.equal(nav.menuItemFor('guard'), 'guard')

// --- Agent Guard tabs ---
assert.deepEqual(nav.GUARD_VIEWS.map(v => v.id), ['activity', 'approvals', 'rules', 'setup'])
assert.equal(nav.isGuardView('rules'), true)
assert.equal(nav.isGuardView('constructor'), false)

// --- Home checklists tick only from real activity ---
const none = { hasKey: false, guardEvents: 0, guardBlocks: 0, rulesSaved: false, reports: 0, rescanned: false, repoConnected: false, cliReport: false, teamPlan: false, teammates: 0, teamActivity: false }
const done = steps => steps.filter(s => s.done).map(s => s.id)
assert.deepEqual(done(start.stepsFor('guard', none)), [], 'a brand-new account has nothing ticked')
assert.deepEqual(start.stepsFor('guard', none).map(s => s.id), ['key', 'protect', 'first-block', 'rules'])
assert.deepEqual(done(start.stepsFor('guard', { ...none, hasKey: true, guardEvents: 3 })), ['key', 'protect'], 'events without a block: the block step waits')
assert.deepEqual(done(start.stepsFor('guard', { ...none, hasKey: true, guardEvents: 3, guardBlocks: 1, rulesSaved: true })), ['key', 'protect', 'first-block', 'rules'])
assert.deepEqual(done(start.stepsFor('scan', { ...none, reports: 1 })), ['scan'])
assert.deepEqual(done(start.stepsFor('scan', { ...none, reports: 2, rescanned: true, repoConnected: true, cliReport: true })), ['scan', 'rescan', 'repo', 'ci'])
assert.deepEqual(done(start.stepsFor('team', { ...none, teamPlan: true, teammates: 2 })), ['team-plan', 'teammates'])

// --- a sensible first suggestion ---
assert.equal(start.suggestGoal(none), null, 'nothing started: ask, do not guess')
assert.equal(start.suggestGoal({ ...none, guardEvents: 1 }), 'guard')
assert.equal(start.suggestGoal({ ...none, reports: 4 }), 'scan')
assert.equal(start.suggestGoal({ ...none, guardEvents: 1, reports: 4 }), 'guard', 'the guard is the newer, headline product')
assert.equal(start.suggestGoal({ ...none, teamPlan: true, teammates: 1, guardEvents: 9 }), 'team')
assert.equal(start.isGoal('guard'), true)
assert.equal(start.isGoal('toString'), false)

// --- report facts ---
assert.deepEqual(start.reportSignals([]), { reports: 0, rescanned: false, cliReport: false })
assert.deepEqual(start.reportSignals([{ agentName: 'a' }, { agentName: 'a', source: 'cli' }, { agentName: 'b' }]), { reports: 3, rescanned: true, cliReport: true })
assert.deepEqual(start.reportSignals([{ agentName: 'a' }, { agentName: 'b' }]), { reports: 2, rescanned: false, cliReport: false })

console.log('dashboardNav.test.mjs: menu, redirects, sub-tabs and Home checklists behave as designed')
