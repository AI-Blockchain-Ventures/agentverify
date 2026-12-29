import type { User } from 'firebase/auth'
import { apiCall } from './v2Api'

export interface Approval { id: string; agent: string; tool: string; title: string; preview: string; reason: string; rule: string | null; status: 'pending' | 'approved' | 'denied' | 'expired'; createdAt: string; expiresAt: string; decidedAt: string | null }
export interface ApprovalList { pending: Approval[]; recent: Approval[] }
export type AskMode = 'block' | 'approve' | 'phone' | 'allow'

export const ANSWER_LABEL: Record<Approval['status'], string> = { pending: 'Waiting', approved: 'Allowed', denied: 'Blocked', expired: 'No answer, so blocked' }
export const secondsLeft = (a: Approval, now: number) => Math.max(0, Math.round((Date.parse(a.expiresAt) - now) / 1000))
export const isTest = (a: Approval) => a.rule === 'phone-test'
/** "Cursor · shop · my-laptop" is the app, then where it runs. */
export function who(a: Approval): { app: string; where: string } {
  const [app, ...rest] = a.agent.split(' · ')
  return { app, where: rest.join(' on ') }
}
/** The command itself, without the guard's "shell: " label. */
export const command = (a: Approval) => a.preview.replace(/^(shell|read|write|fetch|mcp|code): /, '')

export const listApprovals = (user: User) => apiCall<ApprovalList>(user, '/v1/guard/approvals')
export const answer = (user: User, id: string, allow: boolean) => apiCall<Approval>(user, `/v1/guard/approvals/${id}/decision`, { method: 'POST', body: { decision: allow ? 'approve' : 'deny' } })

interface PolicyReply { policy: ({ whenUnattended: AskMode } & Record<string, unknown>) | null; canEdit: boolean }
export async function getAskMode(user: User): Promise<{ mode: AskMode; canEdit: boolean }> {
  const r = await apiCall<PolicyReply>(user, '/v1/guard/policy')
  return { mode: r.policy?.whenUnattended ?? 'block', canEdit: r.canEdit }
}
/** Changes only when to ask; every other rule stays as it is. */
export async function setAskMode(user: User, mode: AskMode): Promise<void> {
  const r = await apiCall<PolicyReply>(user, '/v1/guard/policy')
  await apiCall(user, '/v1/guard/policy', { method: 'POST', body: { policy: { ...(r.policy ?? {}), whenUnattended: mode } } })
}
