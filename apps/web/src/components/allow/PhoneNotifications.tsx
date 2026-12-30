'use client'

import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { getAskMode, setAskMode } from '@/lib/approvals'
import { pushState, turnOffPush, turnOnPush, type PushState } from '@/lib/push'

/** Turning notifications on for the device in your hand, and trying it out. */
export function PhoneNotifications({ user, onTest }: { user: User; onTest: () => Promise<void> }) {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => { void pushState().then(setState).catch(() => setState('unsupported')) }, [])

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true); setNote(null)
    try { await work() } catch (e) { setNote(e instanceof Error ? e.message : 'That didn’t work. Try again.') }
    setState(await pushState().catch(() => 'unsupported' as const)); setBusy(false)
  }
  const on = () => run(async () => {
    await turnOnPush(user)
    // The button says questions will come here, so make that true, unless someone already chose another setting.
    const m = await getAskMode(user)
    if (m.canEdit && m.mode === 'block') await setAskMode(user, 'phone')
  })

  if (!state) return null
  return (
    <div className="allow-card">
      {state === 'on' && <><h2>This device is on</h2><p>It buzzes when an AI needs you.</p><button type="button" className="allow-main" disabled={busy} onClick={() => run(onTest)}>Send a test question</button><button type="button" className="allow-plain" disabled={busy} onClick={() => run(() => turnOffPush(user))}>Turn off on this device</button></>}
      {state === 'off' && <><h2>Get a buzz when an AI asks</h2><p>From now on your AIs ask here before anything risky.</p><button type="button" className="allow-main" disabled={busy} onClick={on}>{busy ? 'Turning on…' : 'Turn on notifications'}</button></>}
      {state === 'install' && <><h2>One step first on iPhone</h2><ol><li>Tap the Share button.</li><li>Tap <b>Add to Home Screen</b>.</li><li>Open Agent Verify from your Home Screen and log in.</li></ol></>}
      {state === 'denied' && <><h2>Notifications are blocked</h2><p>Allow them for aimodularity.com in your browser’s settings, then open this page again.</p></>}
      {state === 'unsupported' && <><h2>No notifications in this browser</h2><p>Keep this page open to answer here, or open it in Chrome or Safari.</p></>}
      {note && <p className="allow-error" role="alert">{note}</p>}
    </div>
  )
}
