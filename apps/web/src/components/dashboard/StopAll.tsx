'use client'

import { useState } from 'react'
import type { useStop } from '@/lib/stop'
import { stopCovers } from '@/lib/stop'

type Stop = ReturnType<typeof useStop>

/** One tap stops everything: it is safe and easy to undo, so it doesn't ask first. */
export function StopAllButton({ stop, className = '' }: { stop: Stop; className?: string }) {
  if (!stop.state || stop.state.stopped) return null
  return (
    <button type="button" disabled={stop.busy} onClick={() => stop.set(true)} style={{ border: '1.5px solid var(--accent-red-text)', color: 'var(--accent-red-text)' }}
      className={`shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3.5 text-sm font-semibold transition-opacity hover:opacity-80 disabled:opacity-60 ${className}`}>
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[2px] bg-current" />{stop.busy ? 'Stopping…' : 'Stop all AIs'}
    </button>
  )
}

/** Shown on every dashboard page while everything is stopped. Starting again takes a second tap. */
export function StopBanner({ stop }: { stop: Stop }) {
  const { state, busy, error, set } = stop
  const [sure, setSure] = useState(false)
  if (!state?.stopped) return error ? <p role="alert" style={{ color: 'var(--accent-red-text)' }} className="mb-5 text-base font-semibold">{error}</p> : null
  const mine = state.by === 'you'
  return (
    <section role="status" style={{ backgroundColor: 'var(--card)', border: '2px solid var(--accent-red-text)' }} className="mb-6 flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="min-w-0">
        <h2 style={{ color: 'var(--accent-red-text)' }} className="text-xl font-semibold">{mine ? 'All your AIs are stopped' : 'Your Team owner stopped all AIs'}</h2>
        <p style={{ color: 'var(--text-secondary)' }} className="mt-1 max-w-2xl text-base leading-relaxed">{stopCovers(state)}{mine ? '' : ' Only the owner can let them work again.'}</p>
        {error && <p role="alert" style={{ color: 'var(--accent-red-text)' }} className="mt-2 text-base">{error}</p>}
      </div>
      {mine && (sure ? (
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" autoFocus disabled={busy} onClick={async () => { await set(false); setSure(false) }} className="min-h-[46px] rounded-full bg-[var(--primary)] px-5 text-base font-semibold text-[color:var(--on-primary)] disabled:opacity-60">Yes, start them</button>
          <button type="button" disabled={busy} onClick={() => setSure(false)} style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-light)' }} className="min-h-[46px] rounded-full px-5 text-base font-semibold">Keep stopped</button>
        </div>
      ) : <button type="button" onClick={() => setSure(true)} style={{ color: 'var(--text-primary)', border: '1px solid var(--border-light)' }} className="min-h-[46px] shrink-0 self-start rounded-full px-5 text-base font-semibold sm:self-center">Let them work again</button>)}
    </section>
  )
}
