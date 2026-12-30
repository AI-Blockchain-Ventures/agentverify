'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth/AuthProvider'
import { answerConnect, readConnect, type ConnectRequest } from '@/lib/connect'
import '@/components/allow/allow.css'

const ICON = '/agentverify/agentverify-icon.png'
const Core = () => <div className="allow-core" aria-hidden="true"><img src={ICON} alt="" width={64} height={64} /></div>
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

/** The one step a person does when their AI sets up Agent Verify: check the code, press Connect. */
export function ConnectScreen() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [code, setCode] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [req, setReq] = useState<ConnectRequest | null>(null)
  const [done, setDone] = useState<'approved' | 'denied' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [onPhone, setOnPhone] = useState(false)
  useEffect(() => { setOnPhone(window.matchMedia('(pointer: coarse) and (max-width: 820px)').matches) }, [])
  useEffect(() => { setCode((new URLSearchParams(window.location.search).get('code') ?? '').toUpperCase()) }, [])
  // Most people arriving here are new, so start at sign up (it has "log in" on it too) and come straight back.
  useEffect(() => {
    if (!loading && !user) router.replace(`/signup?next=${encodeURIComponent('/connect/' + window.location.search)}`)
  }, [loading, user, router])
  useEffect(() => {
    if (!user || !code) return
    let gone = false
    setError(null)
    readConnect(user, code).then(r => { if (!gone) setReq(r) }).catch(e => { if (!gone) setError(e instanceof Error ? e.message : 'Can’t reach Agent Verify. Try again.') })
    return () => { gone = true }
  }, [user, code])

  const answer = async (allow: boolean) => {
    if (!user || !req || busy) return
    setBusy(true); setError(null)
    try { await answerConnect(user, req, allow); setDone(allow ? 'approved' : 'denied') } catch (e) { setError(e instanceof Error ? e.message : 'That didn’t work. Try again.') }
    setBusy(false)
  }

  if (loading || !user || code === null || (code && !req && !error)) return <main className="allow"><div className="allow-idle" role="status"><Core /><p>Opening…</p></div></main>
  const state = done ?? (req && req.status !== 'pending' ? req.status : null)
  return (
    <main className="allow">
      <header><Link href="/dashboard/"><img src={ICON} alt="" width={26} height={26} />Agent Verify</Link></header>
      {state ? (
        <section className={`allow-done ${state}`} role="status">
          <Core />
          <h1>{state === 'approved' ? 'Connected' : 'Not connected'}</h1>
          <p>{state === 'approved' ? 'You’re done here. Close and reopen your AI so it starts asking you first.' : 'Nothing was linked to your account.'}</p>
          {state === 'approved' && <div className="allow-card"><h2>Answer from your phone</h2><p>Add your phone now, so your AIs can ask you anywhere.</p><Link href={onPhone ? '/allow/' : '/dashboard/?tab=guard&view=approvals'} className="allow-main">{onPhone ? 'Use this phone' : 'Add my phone'}</Link></div>}
        </section>
      ) : req ? (
        <>
          <section className="allow-ask" aria-labelledby="connect-title">
            <p className="allow-who">Connect this computer?</p>
            <h1 id="connect-title">{req.name}</h1>
            {!!req.ais.length && <p className="allow-where">{list(req.ais)}</p>}
            <p className="allow-why">Your AI should be showing this same code:</p>
            <p className="connect-code">{req.code}</p>
            <p className="allow-why">Only connect if you just asked for this. Its actions will show in your account, {user.email}.</p>
            {error && <p className="allow-error" role="alert">{error}</p>}
          </section>
          <footer className="allow-answer"><p>Someone sent you this link? Press Cancel.</p><div><button type="button" className="no" disabled={busy} onClick={() => void answer(false)}>Cancel</button><button type="button" className="yes" disabled={busy} onClick={() => void answer(true)}>{busy ? 'Working…' : 'Connect'}</button></div></footer>
        </>
      ) : (
        <section className="allow-idle">
          <Core />
          <h1>{error ? 'That code didn’t work' : 'Type your code'}</h1>
          <p>{error ?? 'Your AI shows it when it sets up Agent Verify.'}</p>
          <form className="allow-card" onSubmit={e => { e.preventDefault(); const c = typed.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length === 8) { setReq(null); setCode(`${c.slice(0, 4)}-${c.slice(4)}`) } else setError('A code has 8 letters and numbers, like BCDF-2346.') }}>
            <label htmlFor="connect-code">Code</label>
            <input id="connect-code" value={typed} onChange={e => setTyped(e.target.value)} placeholder="BCDF-2346" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            <button type="submit" className="allow-main">Continue</button>
          </form>
        </section>
      )}
    </main>
  )
}
