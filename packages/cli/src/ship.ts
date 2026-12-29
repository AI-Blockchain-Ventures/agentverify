import type { ScanResult, Severity } from './types'

/** One scanned file and the verdict the scanner returned for it. */
export interface ShipFile {
  file: string
  result: ScanResult
}

export interface ShipRow {
  file: string
  severity: Severity
  title: string
}

export interface ShipReport {
  /** True when nothing high or critical was found and every file passed the security check. */
  safe: boolean
  filesScanned: number
  /** Must be fixed before shipping: high/critical findings, or a file that did not verify. */
  blockers: ShipRow[]
  /** Worth a look but not blocking: medium/low findings. */
  warnings: ShipRow[]
}

const RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 }

/**
 * Turn per-file scan results into one "safe to ship?" verdict, in plain terms.
 *
 * Safe to ship means: no finding is high or critical, and no file came back NOT_VERIFIED.
 * Medium and low findings are shown as warnings but never block. NOT_ASSESSED (not enough
 * to judge) never blocks on its own — only a real failure or a serious finding does.
 */
export function shipReport(files: ShipFile[]): ShipReport {
  const blockers: ShipRow[] = []
  const warnings: ShipRow[] = []

  for (const { file, result } of files) {
    let serious = false
    for (const f of result.findings) {
      const row: ShipRow = { file, severity: f.severity, title: f.title }
      if (f.severity === 'critical' || f.severity === 'high') {
        blockers.push(row)
        serious = true
      } else {
        warnings.push(row)
      }
    }
    // A file that failed the check but reported no high/critical finding still blocks shipping,
    // so a failure is never silently downgraded to a warning.
    if (result.verdict === 'NOT_VERIFIED' && !serious) {
      blockers.push({ file, severity: 'high', title: 'did not pass the security check' })
    }
  }

  blockers.sort((a, b) => RANK[b.severity] - RANK[a.severity])
  return { safe: blockers.length === 0, filesScanned: files.length, blockers, warnings }
}
