'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth/AuthProvider'
import { ANSWER_LABEL, answer, command, isTest, listApprovals, secondsLeft, who, type Approval, type ApprovalList } from '@/lib/approvals'
import { clearOldNotifications, refreshPush } from '@/lib/push'
import { apiCall } from '@/lib/v2Api'
import { stopCovers, useStop } from '@/lib/stop'
import { PhoneNotifications } from './PhoneNotifications'
import './allow.css'

const ICON = '/agentverify/agentverify-icon.png'
const CHECK_MS = 2500
/** A question that just appeared can't be answered for a moment, so a tap meant for the last one doesn't count. */
const SETTLE_MS = 600

/** The phone screen: one question at a time, with Block and Allow under the thumb. */
export function AllowScreen() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [data, setData] = useState<ApprovalList | null>(null)
  const [wanted, setWanted] = useState<string | null>(null)
  const [done, setDone] = useState<Approval | null>(null)
  const [busy, setBusy] = useState(false)
  const [settled, setSettled] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const stop = useStop(user, 5000)
  const [sure, setSure] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)

  useEffect(() => { setWanted(new URLSearchParams(window.location.search).get('id')) }, [])
  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent('/allow/' + window.location.search)}`)
  }, [loading, user, router])

  const load = useCallback(async () => {
    if (!user) return
    try {
      const list = await listApprovals(user)
      setData(list); setError(null)
      void clearOldNotifications(list.pending.map(a => a.id)).catch(() => {})
    } catch { setError('Can’t reach Agent Verify. Trying again…') }
  }, [user])

  useEffect(() => {
    if (!user) return
    void load()
    void refreshPush(user)
    const poll = setInterval(() => { if (document.visibilityState === 'visible') void load() }, CHECK_MS)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const wake = () => { if (document.visibilityState === 'visible') { setNow(Date.now()); void load() } }
    // A tapped notification tells the open page which question to show.
    const fromNotification = (e: MessageEvent) => { if (typeof e.data?.show === 'string') { setWanted(e.data.show); setDone(null); void load() } }
    document.addEventListener('visibilitychange', wake)
    navigator.serviceWorker?.addEventListener('message', fromNotification)
    return () => { clearInterval(poll); clearInterval(tick); document.removeEventListener('visibilitychange', wake); navigator.serviceWorker?.removeEventListener('message', fromNotification) }
  }, [user, load])

  // Oldest first (it runs out first), unless a notification asked for a certain one.
  const waiting = (data?.pending ?? []).filter(a => secondsLeft(a, now) > 0 && a.id !== done?.id).sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt))
  const current = waiting.find(a => a.id === wanted) ?? waiting[0] ?? null
  const currentId = current?.id
  // The question someone opened may already be answered or out of time: say so instead of showing an empty page.
  const missed = !current && !done && wanted ? data?.recent.find(a => a.id === wanted) ?? null : null

  useEffect(() => {
    setSettled(false)
    if (!currentId || done) return
    title.current?.focus()
    const t = setTimeout(() => setSettled(true), SETTLE_MS)
    return () => clearTimeout(t)
  }, [currentId, done])

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(null), waiting.length ? 1400 : 6000)
    return () => clearTimeout(t)
  }, [done, waiting.length])

  const reply = async (allow: boolean) => {
    if (!user || !current || busy || !settled) return
    setBusy(true)
    try {
      setDone(await answer(user, current.id, allow))
      setWanted(null)
      setError(null)
      navigator.vibrate?.(allow ? 30 : [30, 40, 30])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t save. Try again.')
    } finally {
      setBusy(false)
      void load()
    }
  }

  const test = async () => { if (user) { await apiCall(user, '/v1/push/test', { method: 'POST' }); await load() } }

  if (loading || !user || (!data && !error)) return <main className="allow"><div className="allow-idle" role="status"><Core /><p>Opening…</p></div></main>

  const result = done ?? missed
  return (
    <main className="allow">
      <header><Link href="/dashboard/"><img src={ICON} alt="" width={26} height={26} />Agent Verify</Link>{waiting.length > 1 && !stop.state?.stopped && <span>{waiting.length} waiting</span>}{stop.state && !stop.state.stopped && <button type="button" className="allow-stop" disabled={stop.busy} onClick={() => { setSure(false); setDone(null); setWanted(null); void stop.set(true).then(load); navigator.vibrate?.([40, 40, 40]) }}><i aria-hidden="true" />{stop.busy ? 'Stopping…' : 'Stop all AIs'}</button>}</header>
      {error && <p className="allow-error" role="alert">{error}</p>}
      {stop.error && <p className="allow-error" role="alert">{stop.error}</p>}
      {stop.state?.stopped ? (
        <section className="allow-done denied" role="status">
          <Core />
          <h1>{stop.state.by === 'you' ? 'All your AIs are stopped' : 'Your Team owner stopped all AIs'}</h1>
          <p>{stopCovers(stop.state)}</p>
          {stop.state.by !== 'you' ? <p>Only the owner can let them work again.</p> : sure ? (
            <div className="allow-sure">
              <button type="button" className="allow-main" disabled={stop.busy} onClick={() => void stop.set(false).then(() => setSure(false))}>Yes, start them</button>
              <button type="button" className="allow-plain" disabled={stop.busy} onClick={() => setSure(false)}>Keep stopped</button>
            </div>
          ) : <button type="button" className="allow-again" onClick={() => setSure(true)}>Let them work again</button>}
        </section>
      ) : result ? (
        <section className={`allow-done ${result.status}`} role="status">
          <Core />
          <h1>{result.status === 'approved' ? 'Allowed' : result.status === 'denied' ? 'Blocked' : 'Too late'}</h1>
          <p>{isTest(result) ? (result.status === 'expired' ? 'The test ran out of time. Send another one.' : 'Your phone works. This was only a test.')
            : result.status === 'approved' ? `${who(result).app} can go ahead.` : result.status === 'denied' ? `${who(result).app} was told no.` : 'Nobody answered in time, so it was blocked.'}</p>
          <button type="button" className="allow-plain" onClick={() => { setDone(null); setWanted(null) }}>OK</button>
        </section>
      ) : current ? (
        <Question key={current.id} a={current} now={now} titleRef={title} locked={busy || !settled} onReply={reply} />
      ) : (
        <section className="allow-idle">
          <Core />
          <h1>Nothing is waiting</h1>
          <p>When an AI needs your OK, the question shows up here.</p>
          <PhoneNotifications user={user} onTest={test} />
          {!!data?.recent.length && (
            <details><summary>Your last answers</summary>
              <ul>{data.recent.slice(0, 6).map(a => <li key={a.id}><b className={a.status}>{ANSWER_LABEL[a.status]}</b><span>{who(a).app}: {a.title}</span></li>)}</ul>
            </details>
          )}
        </section>
      )}
    </main>
  )
}

const Core = () => <div className="allow-core" aria-hidden="true"><img src={ICON} alt="" width={64} height={64} /></div>

function Question({ a, now, titleRef, locked, onReply }: { a: Approval; now: number; titleRef: React.RefObject<HTMLHeadingElement>; locked: boolean; onReply: (allow: boolean) => void }) {
  const left = secondsLeft(a, now), total = Math.max(1, (Date.parse(a.expiresAt) - Date.parse(a.createdAt)) / 1000), { app, where } = who(a)
  return (
    <>
      <section className="allow-ask" aria-labelledby="allow-title">
        <p className="allow-who"><b>{app}</b> wants to</p>
        <h1 id="allow-title" ref={titleRef} tabIndex={-1}>{a.title}</h1>
        {where && <p className="allow-where">{where}</p>}
        <pre tabIndex={0} aria-label="Exactly what it wants to do">{command(a)}</pre>
        {a.reason && <p className="allow-why">It asked because this {a.reason.replace(/\.$/, '')}.</p>}
      </section>
      <footer className="allow-answer">
        <div className="allow-time" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, left / total)})` }} /></div>
        <p>{left >= 60 ? `${Math.floor(left / 60)} min ${left % 60} sec` : `${left} seconds`} left, then it’s blocked</p>
        <div><button type="button" className="no" disabled={locked} onClick={() => onReply(false)}>Block</button><button type="button" className="yes" disabled={locked} onClick={() => onReply(true)}>Allow</button></div>
      </footer>
    </>
  )
}
