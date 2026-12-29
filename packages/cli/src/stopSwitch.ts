/**
 * "Stop all AIs": asks Agent Verify whether this account's AIs are stopped. Checked before every action, so it is one
 * small request, and a "not stopped" answer is reused for a few seconds when an agent does many things at once.
 */
export const STOP_FRESH_MS = 3000
export const STOP_REASON = 'You stopped all your AIs in Agent Verify. Nothing can run until a person turns them back on'

export interface StopMemory { stopped: boolean; at: number }

/**
 * Unreachable: a stop we already know about stays on (losing the network must not end it); otherwise the agent
 * carries on, because an outage must not freeze everyone's work. A refused key also keeps a known stop on, so
 * retiring a key in a hurry doesn't start the agent again.
 */
export async function checkStop(opts: { apiKey: string; apiBase: string; ai: string; last: StopMemory | null; now?: number; fetchImpl?: typeof fetch }): Promise<StopMemory> {
  const now = opts.now ?? Date.now()
  const last = opts.last
  if (last && !last.stopped && now >= last.at && now - last.at < STOP_FRESH_MS) return last
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 1500)
  try {
    const res = await (opts.fetchImpl ?? fetch)(`${opts.apiBase}/v1/guard/stop?ai=${encodeURIComponent(opts.ai.slice(0, 40))}`, { signal: ctrl.signal, headers: { Authorization: `Bearer ${opts.apiKey}`, 'User-Agent': 'agentverify-guard/2.6.0' } })
    if (res.ok) {
      const stopped = ((await res.json()) as { stopped?: unknown } | null)?.stopped
      if (typeof stopped === 'boolean') return { stopped, at: now }
    }
  } catch { /* offline or slow */ } finally { clearTimeout(timer) }
  return { stopped: last?.stopped ?? false, at: now }
}
