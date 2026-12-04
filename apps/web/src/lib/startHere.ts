/**
 * The Home page's "what do you want to do first?" checklists. Every step is ticked only by real
 * activity (a key that exists, a decision the guard recorded, a saved report), never by a click.
 * Pure functions so they can be tested without a browser.
 */

export type Goal = 'guard' | 'scan' | 'team'
export const GOALS: Goal[] = ['guard', 'scan', 'team']
export const isGoal = (v: unknown): v is Goal => typeof v === 'string' && (GOALS as string[]).includes(v)

/** What we know about the account, gathered from its own data. */
export interface StartSignals {
  hasKey: boolean            // an API key exists and was not retired
  guardEvents: number        // decisions the guard recorded (any kind, last 30 days)
  guardBlocks: number        // of those, blocked or denied by a person
  rulesSaved: boolean        // company rules saved by this account (or set by its Team owner)
  reports: number            // saved scan reports
  rescanned: boolean         // the same agent scanned at least twice
  repoConnected: boolean     // GitHub App, GitLab or Bitbucket connected
  cliReport: boolean         // a report came from the CLI or CI
  teamPlan: boolean          // on a Team plan (as owner or member)
  teammates: number          // people added to the Team plan
  teamActivity: boolean      // the Team owner can see teammates' guard activity
}

export type StepId =
  | 'key' | 'protect' | 'first-block' | 'rules'
  | 'scan' | 'rescan' | 'repo' | 'ci'
  | 'team-plan' | 'teammates' | 'team-rules' | 'team-activity'

export function stepsFor(goal: Goal, s: StartSignals): { id: StepId; done: boolean }[] {
  if (goal === 'guard') return [
    { id: 'key', done: s.hasKey },
    { id: 'protect', done: s.guardEvents > 0 },
    { id: 'first-block', done: s.guardBlocks > 0 },
    { id: 'rules', done: s.rulesSaved },
  ]
  if (goal === 'scan') return [
    { id: 'scan', done: s.reports > 0 },
    { id: 'rescan', done: s.rescanned },
    { id: 'repo', done: s.repoConnected },
    { id: 'ci', done: s.cliReport },
  ]
  return [
    { id: 'team-plan', done: s.teamPlan },
    { id: 'teammates', done: s.teammates > 0 },
    { id: 'team-rules', done: s.rulesSaved },
    { id: 'team-activity', done: s.teamActivity },
  ]
}

/** A sensible first pick when the person hasn't chosen yet: what they have already started. */
export function suggestGoal(s: StartSignals): Goal | null {
  if (s.teamPlan && s.teammates > 0) return 'team'
  if (s.guardEvents > 0) return 'guard'
  if (s.reports > 0) return 'scan'
  return null
}

/** Report facts the scan checklist needs, from the saved reports. */
export function reportSignals(reports: Array<{ agentName?: unknown; fileName?: unknown; reportId?: unknown; source?: unknown; _source?: unknown }>): Pick<StartSignals, 'reports' | 'rescanned' | 'cliReport'> {
  const counts = new Map<string, number>()
  for (const r of reports) {
    const key = String(r.agentName ?? r.fileName ?? r.reportId ?? '')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return {
    reports: reports.length,
    rescanned: reports.length >= 2 && [...counts.values()].some(n => n >= 2),
    cliReport: reports.some(r => r.source === 'cli' || r._source === 'cli'),
  }
}
