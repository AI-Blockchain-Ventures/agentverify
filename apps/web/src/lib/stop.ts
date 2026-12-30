'use client'

import { useCallback, useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { apiCall } from './v2Api'

export interface StopState { stopped: boolean; since: string | null; by: 'you' | 'team-owner' | null; ais: string[] }
const CHANGED = 'agentverify:stop'

/** The "Stop all AIs" switch. Every button and banner on the page shares the same answer. */
export function useStop(user: User | null, everyMs: number) {
  const [state, setState] = useState<StopState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    try { setState(await apiCall<StopState>(user, '/v1/guard/stop')) } catch { /* keep the last answer; the next check tries again */ }
  }, [user])

  useEffect(() => {
    void load()
    const check = () => { if (document.visibilityState === 'visible') void load() }
    const poll = setInterval(check, everyMs)
    const changed = (e: Event) => setState((e as CustomEvent<StopState>).detail)
    document.addEventListener('visibilitychange', check)
    window.addEventListener(CHANGED, changed)
    return () => { clearInterval(poll); document.removeEventListener('visibilitychange', check); window.removeEventListener(CHANGED, changed) }
  }, [load, everyMs])

  const set = useCallback(async (stopped: boolean) => {
    if (!user) return
    setBusy(true); setError(null)
    try {
      const next = await apiCall<StopState>(user, '/v1/guard/stop', { method: 'POST', body: { stopped } })
      window.dispatchEvent(new CustomEvent(CHANGED, { detail: next }))
    } catch {
      setError(stopped ? 'That didn’t go through, so your AIs are still working. Try again.' : 'That didn’t go through, so your AIs are still stopped. Try again.')
    } finally { setBusy(false) }
  }, [user])

  return { state, busy, error, set }
}

const names = (ais: string[]) => (ais.length < 2 ? ais.join('') : `${ais.slice(0, -1).join(', ')} and ${ais[ais.length - 1]}`)

/** What the stop covers, said so nobody trusts it for an AI that isn't connected. */
export function stopCovers(s: StopState): string {
  if (!s.ais.length) return 'No AI has checked in with your key in the last 7 days, so this may not be reaching any. Connect your AI first.'
  return `${names(s.ais)} can’t do anything new. A command that was already running may still finish.`
}
