'use client'

import { useState } from 'react'
import type { User } from 'firebase/auth'
import { CodeBlock } from '@/components/developers/CodeBlock'
import { getApiBaseUrl } from '@/lib/billing'
import { shipReport, type ShipScan, type ShipReport } from '@/lib/safeToShip'

const MAX_FILES = 25
const MAX_BYTES = 100 * 1024

const card = { backgroundColor: 'var(--card)', border: '1px solid var(--border)' }

/**
 * "Safe to ship?" — a plain go/no-go before you deploy what your AI built.
 * The terminal command (npx agentverify ship) checks the whole project; the in-browser
 * picker is a quick check of the files you changed, using the same rule (see lib/safeToShip).
 */
export function SafeToShip({ user }: { user: User }) {
  const [report, setReport] = useState<ShipReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState<string | null>(null)

  const onFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !user) return
    setError(null)
    setReport(null)
    setBusy(true)
    const files = Array.from(fileList).slice(0, MAX_FILES)
    const scans: ShipScan[] = []
    try {
      const token = await user.getIdToken()
      const base = getApiBaseUrl()
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        setProgress(`Checking ${i + 1} of ${files.length}: ${file.name}`)
        if (file.size > MAX_BYTES) { scans.push({ file: file.name, verdict: 'NOT_ASSESSED', findings: [] }); continue }
        const content = await file.text()
        if (!content.trim()) continue
        const res = await fetch(`${base}/v1/scan`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, fileName: file.name, fileSize: content.length }),
        })
        if (res.status === 429) {
          setError('You’ve used all your scans for this month. Run “npx agentverify ship” from your terminal instead — it uses your own key, not this quota.')
          return
        }
        if (res.status === 401) { setError('Sign in again to run the check.'); return }
        const data = await res.json().catch(() => ({})) as ShipScan & { error?: string }
        scans.push({ file: file.name, verdict: data.verdict, findings: data.findings })
      }
      if (scans.length === 0) { setError('None of those files could be checked.'); return }
      setReport(shipReport(scans))
    } catch {
      setError('Network error while checking. Please retry.')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section style={card} className="rounded-3xl p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: 'var(--accent-purple-text)' }}>Before you deploy</p>
        <h2 style={{ color: 'var(--text-primary)' }} className="mt-1 text-xl font-semibold">Safe to ship?</h2>
        <p style={{ color: 'var(--text-muted)' }} className="mt-1 text-sm leading-relaxed">Check what your AI built for leaked keys, secrets and other risks before it goes live. Run this in your project folder:</p>
        <div className="mt-4"><CodeBlock code={'npx agentverify ship'} label="Terminal" /></div>
        <p style={{ color: 'var(--text-muted)' }} className="mt-3 text-sm leading-relaxed">It prints <span className="font-semibold" style={{ color: 'var(--accent-green-text)' }}>Safe to ship ✓</span> or the few things to fix first, and exits non-zero when it isn’t — so you can gate a deploy on it in CI.</p>
      </section>

      <section style={card} className="rounded-3xl p-6">
        <h3 style={{ color: 'var(--text-primary)' }} className="text-base font-semibold">Or check right here</h3>
        <p style={{ color: 'var(--text-muted)' }} className="mt-1 text-sm leading-relaxed">Pick the files your AI changed (up to {MAX_FILES}). Each one uses a scan from your monthly quota.</p>
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--on-primary)', opacity: busy ? 0.6 : 1 }}>
          {busy ? 'Checking…' : 'Choose files to check'}
          <input type="file" multiple className="hidden" disabled={busy} onChange={e => onFiles(e.target.files)} />
        </label>

        {busy && <p style={{ color: 'var(--text-muted)' }} className="mt-3 text-sm">{progress || 'Checking…'}</p>}
        {error && <p role="alert" style={{ color: 'var(--accent-orange-text)' }} className="mt-3 text-sm">{error}</p>}

        {report && (
          <div className="mt-5">
            {report.safe ? (
              <div className="rounded-2xl p-5" style={{ border: '2px solid var(--accent-green-text)' }}>
                <p style={{ color: 'var(--accent-green-text)' }} className="text-lg font-semibold">✓ Safe to ship</p>
                <p style={{ color: 'var(--text-secondary)' }} className="mt-1 text-sm">Checked {report.filesScanned} file{report.filesScanned === 1 ? '' : 's'}, nothing serious found.{report.warnings.length > 0 ? ` ${report.warnings.length} minor note${report.warnings.length === 1 ? '' : 's'}.` : ''}</p>
              </div>
            ) : (
              <div className="rounded-2xl p-5" style={{ border: '2px solid var(--accent-red-text)' }}>
                <p style={{ color: 'var(--accent-red-text)' }} className="text-lg font-semibold">✗ Not yet — {report.blockers.length} thing{report.blockers.length === 1 ? '' : 's'} to fix</p>
                <ul className="mt-3 space-y-2">
                  {report.blockers.slice(0, 20).map((b, i) => (
                    <li key={`${b.file}-${i}`} className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                      <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{b.file}</span>: {b.title} <span style={{ color: 'var(--text-muted)' }}>({b.severity})</span>
                    </li>
                  ))}
                </ul>
                {report.blockers.length > 20 && <p style={{ color: 'var(--text-muted)' }} className="mt-2 text-xs">…and {report.blockers.length - 20} more.</p>}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
