/**
 * The dashboard's menu, in one place: the sidebar, the phone menu, the sub-tabs and the old-address
 * redirects all read from here. No page was removed in the 2026-12 simplification; pages were grouped,
 * and every old ?tab= address still opens the right place.
 */
import type { DashboardTab } from '@/types'

export interface NavItem { id: DashboardTab; label: string; hint?: string }
export interface NavSection { label: string; items: NavItem[] }

export const NAV_SECTIONS: NavSection[] = [
  { label: '', items: [{ id: 'overview', label: 'Home' }] },
  { label: 'Protect', items: [
    { id: 'guard', label: 'Agent Guard', hint: 'Claude Code · Cursor' },
    { id: 'redteam', label: 'Injection tests' },
  ] },
  { label: 'Check', items: [
    { id: 'scan', label: 'Scan an agent' },
    { id: 'github', label: 'Pull requests' },
    { id: 'profiles', label: 'Public profiles' },
  ] },
]

/** Below the main menu: account and setup pages. */
export const NAV_FOOTER: NavItem[] = [
  { id: 'connect', label: 'Connect', hint: 'API key · CLI · editors · Slack' },
  { id: 'workspace', label: 'Team' },
  { id: 'billing', label: 'Billing' },
  { id: 'settings', label: 'Settings' },
]

/** Pages shown as sub-tabs of one menu item. The first one is where the menu item goes. */
export const SCAN_GROUP: NavItem[] = [
  { id: 'scan', label: 'New scan' },
  { id: 'ship', label: 'Safe to ship?' },
  { id: 'reports', label: 'Reports' },
  { id: 'agents', label: 'Agents' },
  { id: 'checks', label: 'Check library' },
  { id: 'policies', label: 'Policies' },
]

export type GuardView = 'activity' | 'approvals' | 'rules' | 'setup'
export const GUARD_VIEWS: { id: GuardView; label: string }[] = [
  { id: 'activity', label: 'Activity' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'rules', label: 'Company rules' },
  { id: 'setup', label: 'Set up' },
]
export const isGuardView = (v: unknown): v is GuardView => GUARD_VIEWS.some(g => g.id === v)

/** Old addresses that now live elsewhere. */
const MOVED: Partial<Record<DashboardTab, DashboardTab>> = { api: 'connect', integrations: 'connect' }

const ALL_TABS: DashboardTab[] = ['overview', 'agents', 'scan', 'ship', 'reports', 'checks', 'policies', 'workspace', 'billing', 'integrations', 'github', 'guard', 'redteam', 'profiles', 'api', 'connect', 'settings']

/** Turns any ?tab= value (old, new or unknown) into the page to show. */
export function resolveTab(requested: string | null | undefined): DashboardTab {
  if (!requested || !(ALL_TABS as string[]).includes(requested)) return 'overview'
  const tab = requested as DashboardTab
  return MOVED[tab] ?? tab
}

/** The menu item that should look selected for a page (sub-tabs light up their parent). */
export function menuItemFor(tab: DashboardTab): DashboardTab {
  if (SCAN_GROUP.some(i => i.id === tab)) return 'scan'
  return MOVED[tab] ?? tab
}
