'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import type { User } from 'firebase/auth'
import { apiCall } from '@/lib/v2Api'
import { getAskMode, setAskMode, type Approval, type AskMode } from '@/lib/approvals'
import type { PushInfo } from '@/lib/push'

const MODES: Array<{ id: AskMode; title: string; body: string }> = [
  { id: 'phone', title: 'Always ask my phone', body: 'Every risky action waits for your answer, even when you’re at the computer.' },
  { id: 'approve', title: 'Only when I’m away', body: 'At the computer your AI asks on the screen. When it runs on its own, it asks your phone.' },
  { id: 'block', title: 'Don’t ask when I’m away', body: 'When your AI runs on its own, risky actions are blocked.' },
]
const card = { backgroundColor: 'var(--card)', border: '1px solid var(--border)' }
const head = { color: 'var(--text-primary)' }, muted = { color: 'var(--text-muted)' }

/** Three steps on the computer: scan the code, try it, choose when to ask. */
export function AddPhone({ user }: { user: User }) {
  const [info, setInfo] = useState<PushInfo | null>(null)
  const [ask, setAsk] = useState<{ mode: AskMode; canEdit: boolean } | null>(null)
  const [test, setTest] = useState<Approval | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { const [i, a] = await Promise.all([apiCall<PushInfo>(user, '/v1/push'), getAskMode(user)]); setInfo(i); setAsk(a); setError(null) } catch { setError('Could not load your phones. Trying again…') }
  }, [user])
  // The phone is set up somewhere else, so keep looking while this is open.
  useEffect(() => {
    void load()
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load() }, 5000)
    return () => clearInterval(t)
  }, [load])

  const testId = test?.status === 'pending' ? test.id : null
  useEffect(() => {
    if (!testId) return
    const t = setInterval(() => { void apiCall<Approval>(user, `/v1/guard/approvals/${testId}`).then(setTest).catch(() => {}) }, 1500)
    return () => clearInterval(t)
  }, [testId, user])

  const run = async (work: () => Promise<void>) => { try { await work(); setError(null) } catch (e) { setError(e instanceof Error ? e.message : 'That didn’t work. Try again.') } }
  const devices = info?.devices ?? []
  if (!info || !ask) return error ? <p className="text-sm" style={{ color: 'var(--accent-orange-text)' }}>{error}</p> : <div style={card} className="h-64 rounded-3xl" role="status" aria-label="Loading" />

  return (
    <section style={card} className="rounded-3xl p-6" aria-labelledby="add-phone">
      <div className="grid gap-6 sm:grid-cols-[168px_1fr] sm:items-center">
        {/* Always the live site: a phone can't open an address on this computer. */}
        <img src="/agentverify/app/phone-code.svg" alt="Scan code that opens aimodularity.com/agentverify/allow on your phone" width={168} height={168} className="hidden rounded-2xl sm:block" />
        <div>
          <h2 id="add-phone" style={head} className="text-2xl font-semibold tracking-tight">{devices.length ? 'Add another phone' : 'Add your phone'}</h2>
          <Link href="/allow/" className="mt-4 inline-flex min-h-[48px] items-center rounded-full bg-[var(--primary)] px-6 text-base font-semibold text-[color:var(--on-primary)] sm:hidden">Use this phone</Link>
          <ol style={{ color: 'var(--text-secondary)' }} className="mt-3 hidden list-decimal space-y-1.5 pl-5 text-base leading-relaxed sm:block">
            <li>Point your phone’s camera at the code.</li>
            <li>Log in with this same account.</li>
            <li>Tap <b style={head}>Turn on notifications</b>.</li>
          </ol>
          {!info.available && <p className="mt-3 text-sm" style={{ color: 'var(--accent-orange-text)' }}>Notifications aren’t switched on yet. You can still answer on that page while it’s open.</p>}
        </div>
      </div>

      {devices.length > 0 && (
        <div className="mt-6 pt-5" style={{ borderTop: '1px solid var(--border)' }}>
          <ul className="space-y-1">
            {devices.map(d => (
              <li key={d.id} className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-3">
                <span style={head} className="text-sm font-medium">{d.label} <span style={muted} className="font-normal">added {new Date(d.addedAt).toLocaleDateString()}</span></span>
                <button type="button" onClick={() => run(async () => setInfo(await apiCall<PushInfo>(user, `/v1/push?id=${d.id}`, { method: 'DELETE' })))} className="min-h-[44px] text-sm underline underline-offset-4" style={muted} aria-label={`Remove ${d.label}`}>Remove</button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" disabled={!!testId} onClick={() => run(async () => setTest(await apiCall<Approval>(user, '/v1/push/test', { method: 'POST' })))} className="min-h-[44px] rounded-full bg-[var(--primary)] px-5 text-sm font-semibold text-[color:var(--on-primary)] hover:bg-[var(--primary-hover)] disabled:opacity-60">Send a test question</button>
            <p role="status" className="text-sm" style={{ color: test && test.status !== 'pending' && test.status !== 'expired' ? 'var(--accent-green-text)' : 'var(--text-muted)' }}>
              {!test ? '' : test.status === 'pending' ? 'Sent. Answer it on your phone.' : test.status === 'expired' ? 'No answer came back. Check that your phone is online, then try again.' : `You pressed ${test.status === 'approved' ? 'Allow' : 'Block'}. Your phone works.`}
            </p>
          </div>
        </div>
      )}

      <fieldset className="mt-6 pt-5" style={{ borderTop: '1px solid var(--border)' }} disabled={!ask.canEdit}>
        <legend className="sr-only">When should your AI ask you?</legend>
        <p aria-hidden="true" style={head} className="text-base font-semibold">When should your AI ask you?</p>
        <div className="mt-3 grid gap-2.5 lg:grid-cols-3">
          {MODES.map(m => {
            const on = ask.mode === m.id
            return (
              <label key={m.id} className="flex cursor-pointer gap-3 rounded-2xl p-4" style={{ backgroundColor: on ? 'var(--tint)' : 'var(--surface)', boxShadow: `inset 0 0 0 ${on ? '2px var(--primary)' : '1px var(--border)'}` }}>
                <input type="radio" name="ask-mode" checked={on} onChange={() => run(async () => { const before = ask; setAsk({ ...ask, mode: m.id }); try { await setAskMode(user, m.id) } catch (e) { setAsk(before); throw e } })} className="mt-1 h-4 w-4 shrink-0" style={{ accentColor: 'var(--primary)' }} />
                <span><span style={head} className="block text-sm font-semibold">{m.title}</span><span style={muted} className="mt-1 block text-sm leading-relaxed">{m.body}</span></span>
              </label>
            )
          })}
        </div>
        <p style={muted} className="mt-3 text-sm">
          {!ask.canEdit ? 'Your Team owner chooses this for your team.' : ask.mode === 'allow' ? 'Right now your AI decides by itself when you’re away. Pick one of these to change that.' : 'A change reaches your AIs within 5 minutes.'}
        </p>
      </fieldset>
      {error && <p className="mt-3 text-sm" role="alert" style={{ color: 'var(--accent-orange-text)' }}>{error}</p>}
    </section>
  )
}
