'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { User } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import type { DashboardTab } from '@/types'
import { db } from '@/lib/firebase'
import { apiCall } from '@/lib/v2Api'
import { isRetiredApiKey } from '@/lib/apiKeyRetirement'
import { copyToClipboard } from '@/lib/clipboard'
import type { GuardView } from '@/lib/dashboardNav'
import { GOALS, isGoal, reportSignals, stepsFor, suggestGoal, type Goal, type StartSignals, type StepId } from '@/lib/startHere'

const GOAL_KEY = 'agentverify-goal'
const hiddenKey = (g: Goal) => `agentverify-start-hidden-${g}`
const PROTECT = 'npx agentverify@latest protect'

const GOAL_CARDS: Record<Goal, { icon: string; title: string; body: string }> = {
  guard: { icon: '🛡️', title: 'Protect my coding agent', body: 'Stop Claude Code or Cursor from reading secrets, deleting things or pushing to main.' },
  scan: { icon: '🔍', title: 'Check my AI agent', body: "Scan an agent's code, tools and MCP config, get fixes, and check every pull request." },
  team: { icon: '👥', title: 'Set up my team', body: 'Company rules for every developer, approvals from your phone, and shared activity.' },
}

const GOAL_NAME: Record<Goal, string> = { guard: 'Protect my coding agent', scan: 'Check my AI agent', team: 'Set up my team' }

function readLocal(key: string): string | null { try { return window.localStorage.getItem(key) } catch { return null } }
function writeLocal(key: string, value: string | null) { try { if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value) } catch { /* storage blocked: only this visit remembers */ } }

/** Home: "what do you want to do first?", then a 4-step checklist that ticks itself from real activity. */
export function StartHere({ user, reports, isTeamPlan, onOpen }: {
  user: User
  reports: Array<{ agentName?: unknown; fileName?: unknown; reportId?: unknown; source?: unknown; _source?: unknown }>
  isTeamPlan: boolean
  onOpen: (tab: DashboardTab, view?: GuardView) => void
}) {
  const [signals, setSignals] = useState<StartSignals | null>(null)
  const [goal, setGoal] = useState<Goal | null>(null)
  const [chosen, setChosen] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback)
    Promise.all([
      safe(getDoc(doc(db, 'users', user.uid, 'apiKeys', 'default')).then(s => s.exists() && !isRetiredApiKey(s.data().createdAt)), false),
      safe(apiCall<{ events?: Array<{ decision: string }>; scope?: string; people?: unknown[] }>(user, '/v1/guard/events'), { events: [] as Array<{ decision: string }> }),
      safe(apiCall<{ updatedAt?: string | null; source?: string }>(user, '/v1/guard/policy'), {} as { updatedAt?: string | null; source?: string }),
      safe(apiCall<{ installations?: unknown[] }>(user, '/v1/github/installations').then(r => (r.installations?.length ?? 0) > 0), false),
      safe(apiCall<{ connections?: unknown[] }>(user, '/v1/vcs/connections').then(r => (r.connections?.length ?? 0) > 0), false),
      safe(apiCall<{ role?: string; members?: unknown[] }>(user, '/v1/team'), {} as { role?: string; members?: unknown[] }),
    ]).then(([hasKey, guard, policy, gh, vcs, team]) => {
      if (cancelled) return
      const events = guard.events ?? []
      setSignals({
        hasKey,
        guardEvents: events.length,
        guardBlocks: events.filter(e => e.decision === 'blocked' || e.decision === 'rejected').length,
        rulesSaved: Boolean(policy.updatedAt) || policy.source === 'team',
        ...reportSignals(reports),
        repoConnected: gh || vcs,
        teamPlan: isTeamPlan || team.role === 'member',
        teammates: team.role === 'owner' ? (team.members?.length ?? 0) : team.role === 'member' ? 1 : 0,
        teamActivity: guard.scope === 'team' && (guard.people?.length ?? 0) > 0,
      })
    })
    return () => { cancelled = true }
  }, [user, reports, isTeamPlan])

  // The goal the person picked before, or a suggestion from what they've already started.
  useEffect(() => {
    if (!signals) return
    const saved = readLocal(GOAL_KEY)
    const g = isGoal(saved) ? saved : suggestGoal(signals)
    setGoal(g)
    setChosen(isGoal(saved))
    setHidden(g ? readLocal(hiddenKey(g)) === '1' : false)
  }, [signals])

  if (!signals) return null

  const pick = (g: Goal) => {
    setGoal(g)
    setChosen(true)
    writeLocal(GOAL_KEY, g)
    setHidden(readLocal(hiddenKey(g)) === '1')
  }
  const hide = () => { if (goal) { writeLocal(hiddenKey(goal), '1'); setHidden(true) } }
  const show = () => { if (goal) { writeLocal(hiddenKey(goal), null); setHidden(false) } }

  const steps = goal ? stepsFor(goal, signals) : []
  const doneCount = steps.filter(s => s.done).length
  const allDone = steps.length > 0 && doneCount === steps.length

  const secondary = 'rounded-xl px-3 py-1.5 text-xs font-semibold hover:opacity-80'
  const secondaryStyle = { border: '1px solid var(--border)', color: 'var(--text-primary)' }
  const primary = 'rounded-xl bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90'

  const STEP_TEXT: Record<StepId, { title: string; body: React.ReactNode; action: React.ReactNode }> = {
    key: { title: 'Create your API key', body: 'It connects the guard on your computer to this dashboard.', action: <button onClick={() => onOpen('connect')} className={primary}>Create key</button> },
    protect: {
      title: 'Run one command in your project',
      body: <>Run <code className="font-mono">{PROTECT}</code> with <code className="font-mono">AGENTVERIFY_API_KEY</code> set, then restart Claude Code or Cursor.</>,
      action: <button onClick={async () => { if (await copyToClipboard(PROTECT)) { setCopied(true); setTimeout(() => setCopied(false), 2000) } }} className={secondary} style={secondaryStyle}>{copied ? '✓ Copied' : 'Copy command'}</button>,
    },
    'first-block': { title: 'See your first block', body: 'Ask your agent to show you your .env file. The block appears in Activity, and this step ticks itself.', action: <button onClick={() => onOpen('guard', 'activity')} className={secondary} style={secondaryStyle}>Open Activity</button> },
    rules: { title: 'Choose your rules', body: 'Turn rules on or off, add your own, and decide what happens when nobody is watching.', action: <button onClick={() => onOpen('guard', 'rules')} className={secondary} style={secondaryStyle}>Open rules</button> },
    scan: { title: 'Scan your first agent', body: 'Paste code, drop files or a .zip, link a GitHub repo, or check your MCP config.', action: <button onClick={() => onOpen('scan')} className={primary}>Scan now</button> },
    rescan: { title: 'Fix the top issue and re-scan', body: 'Start with the "Fix first" item, then scan the same agent again to confirm it is gone.', action: <button onClick={() => onOpen('scan')} className={secondary} style={secondaryStyle}>Re-scan</button> },
    repo: { title: 'Check every pull request', body: 'Install the GitHub App (or connect GitLab/Bitbucket) so every pull request is checked before it merges.', action: <button onClick={() => onOpen('github')} className={secondary} style={secondaryStyle}>Connect</button> },
    ci: { title: 'Add Agent Verify to your editor or CI', body: 'Use the VS Code extension, the MCP server in Claude Code / Cursor, or the CLI in CI.', action: <Link href="/developers#mcp" className={secondary} style={secondaryStyle}>Set up</Link> },
    'team-plan': { title: 'Start the Team plan', body: 'Every member gets Pro, and your rules and activity cover the whole team.', action: <button onClick={() => onOpen('billing')} className={primary}>See Team plan</button> },
    teammates: { title: 'Add your teammates', body: 'Add people by email under Billing. Each one creates their own API key.', action: <button onClick={() => onOpen('billing')} className={secondary} style={secondaryStyle}>Add people</button> },
    'team-rules': { title: 'Set company rules once', body: "Every teammate's coding agent follows them within 5 minutes.", action: <button onClick={() => onOpen('guard', 'rules')} className={secondary} style={secondaryStyle}>Open rules</button> },
    'team-activity': { title: "See your team's activity", body: 'Once teammates run the guard with their key, their agents show up live, with secrets masked.', action: <button onClick={() => onOpen('guard', 'activity')} className={secondary} style={secondaryStyle}>Open Activity</button> },
  }

  return (
    <section style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)' }} className="av-animate-rise rounded-3xl p-5" aria-label="Start here">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 style={{ color: 'var(--text-primary)' }} className="text-lg font-semibold">{chosen ? 'Your next steps' : 'What do you want to do first?'}</h2>
          <p style={{ color: 'var(--text-muted)' }} className="mt-0.5 text-sm">{chosen ? 'You can switch any time.' : 'Pick one to get a short checklist. You can switch any time.'}</p>
        </div>
      </div>

      <div role="radiogroup" aria-label="What do you want to do first?" className="mt-4 grid gap-3 md:grid-cols-3">
        {GOALS.map(g => {
          const on = goal === g
          return (
            <button key={g} role="radio" aria-checked={on} onClick={() => pick(g)} className="rounded-2xl p-4 text-left transition-colors"
              style={{ backgroundColor: on ? 'rgba(124,58,237,0.08)' : 'var(--surface)', border: on ? '2px solid #7C3AED' : '1px solid var(--border)', padding: on ? 15 : 16 }}>
              <span aria-hidden="true" className="text-xl">{GOAL_CARDS[g].icon}</span>
              <span style={{ color: 'var(--text-primary)' }} className="mt-1.5 block text-sm font-semibold">{GOAL_CARDS[g].title}</span>
              <span style={{ color: 'var(--text-muted)' }} className="mt-1 block text-xs leading-relaxed">{GOAL_CARDS[g].body}</span>
            </button>
          )
        })}
      </div>

      {goal && hidden && (
        <p style={{ color: 'var(--text-muted)' }} className="mt-4 text-xs">Checklist hidden. <button onClick={show} className="underline underline-offset-2 hover:opacity-80">Show it</button></p>
      )}

      {goal && !hidden && (
        <div className="mt-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--accent-purple-text)]">{GOAL_NAME[goal]} · {doneCount} of {steps.length} done</p>
              <div className="mt-2 h-1.5 w-40 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--border)' }}>
                <div className="h-full rounded-full bg-[#7C3AED] transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
              </div>
            </div>
            <button onClick={hide} style={{ color: 'var(--text-muted)' }} className="text-xs underline-offset-2 hover:underline">Hide</button>
          </div>
          {allDone ? (
            <p className="rounded-2xl px-4 py-3 text-sm font-semibold" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--accent-green-text)' }}>✓ All set. Everything here is done.</p>
          ) : (
            <ol className="space-y-2">
              {steps.map((step, i) => {
                const t = STEP_TEXT[step.id]
                return (
                  <li key={step.id} data-step={step.id} data-done={step.done} style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }} className="flex flex-col gap-3 rounded-2xl px-4 py-3 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${step.done ? 'bg-[#10B981] text-white' : 'bg-[var(--card)] text-[var(--text-muted)]'}`} style={step.done ? undefined : { border: '1px solid var(--border)' }} aria-label={step.done ? 'Done' : `Step ${i + 1}`}>
                        {step.done ? '✓' : i + 1}
                      </span>
                      <div className="min-w-0">
                        <p style={{ color: 'var(--text-primary)' }} className={`text-sm font-semibold ${step.done ? 'line-through opacity-60' : ''}`}>{t.title}</p>
                        {!step.done && <p style={{ color: 'var(--text-muted)' }} className="mt-0.5 text-xs leading-5">{t.body}</p>}
                      </div>
                    </div>
                    {!step.done && <div className="shrink-0 pl-9 sm:pl-0">{t.action}</div>}
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  )
}
