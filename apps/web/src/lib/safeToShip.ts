import type { Severity } from '@/types'

/** One file's scan result, as /v1/scan returns it (verdict strings vary in spacing/casing across the codebase). */
export interface ShipScan {
  file: string
  verdict?: string
  findings?: Array<{ severity?: Severity; title?: string; id?: string }> | string[]
}

export interface ShipRow {
  file: string
  severity: Severity
  title: string
}

export interface ShipReport {
  safe: boolean
  filesScanned: number
  blockers: ShipRow[]
  warnings: ShipRow[]
}

const RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 }

/** A verdict counts as a failure only when it clearly says "not verified" (any spacing/casing). */
function isFailure(verdict?: string): boolean {
  return (verdict ?? '').toUpperCase().replace(/\s+/g, '_') === 'NOT_VERIFIED'
}

/**
 * Same rule as the `agentverify ship` CLI command: safe to ship means no finding is high or
 * critical and no file failed the security check. Medium/low are warnings; a failure is never
 * downgraded to a warning.
 */
export function shipReport(scans: ShipScan[]): ShipReport {
  const blockers: ShipRow[] = []
  const warnings: ShipRow[] = []

  for (const s of scans) {
    let serious = false
    const findings = Array.isArray(s.findings) ? s.findings : []
    for (const f of findings) {
      if (typeof f === 'string') continue // legacy string findings carry no severity
      const severity = (f.severity ?? 'low') as Severity
      const title = f.title ?? f.id ?? 'security issue'
      if (severity === 'critical' || severity === 'high') {
        blockers.push({ file: s.file, severity, title })
        serious = true
      } else {
        warnings.push({ file: s.file, severity, title })
      }
    }
    if (isFailure(s.verdict) && !serious) {
      blockers.push({ file: s.file, severity: 'high', title: 'did not pass the security check' })
    }
  }

  blockers.sort((a, b) => RANK[b.severity] - RANK[a.severity])
  return { safe: blockers.length === 0, filesScanned: scans.length, blockers, warnings }
}
