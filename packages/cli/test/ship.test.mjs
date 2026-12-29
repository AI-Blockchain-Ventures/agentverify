import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shipReport } from '../dist/ship.mjs'

const file = (name, verdict, findings = []) => ({ file: name, result: { verdict, riskScore: 0, findings } })
const finding = (severity, title = `${severity} issue`) => ({ id: `${severity}-1`, title, severity })

test('safe to ship: all verified, no serious findings', () => {
  const r = shipReport([file('a.ts', 'VERIFIED'), file('b.ts', 'VERIFIED', [finding('low'), finding('medium')])])
  assert.equal(r.safe, true)
  assert.equal(r.filesScanned, 2)
  assert.equal(r.blockers.length, 0)
  assert.equal(r.warnings.length, 2) // low + medium are notes, not blockers
})

test('a high finding blocks shipping', () => {
  const r = shipReport([file('server.ts', 'NOT_VERIFIED', [finding('high', 'hardcoded API key')])])
  assert.equal(r.safe, false)
  assert.equal(r.blockers.length, 1)
  assert.equal(r.blockers[0].title, 'hardcoded API key')
})

test('a critical finding blocks shipping', () => {
  const r = shipReport([file('x.ts', 'NOT_VERIFIED', [finding('critical')])])
  assert.equal(r.safe, false)
  assert.equal(r.blockers[0].severity, 'critical')
})

test('NOT_VERIFIED with no serious finding still blocks (never downgraded to a warning)', () => {
  const r = shipReport([file('weird.json', 'NOT_VERIFIED', [finding('low')])])
  assert.equal(r.safe, false)
  assert.equal(r.blockers.length, 1)
  assert.equal(r.blockers[0].title, 'did not pass the security check')
})

test('NOT_ASSESSED alone does not block', () => {
  const r = shipReport([file('notes.md', 'NOT_ASSESSED')])
  assert.equal(r.safe, true)
  assert.equal(r.blockers.length, 0)
})

test('blockers are sorted most severe first', () => {
  const r = shipReport([file('a.ts', 'NOT_VERIFIED', [finding('high'), finding('critical')])])
  assert.deepEqual(r.blockers.map(b => b.severity), ['critical', 'high'])
})

test('empty input is trivially safe', () => {
  const r = shipReport([])
  assert.equal(r.safe, true)
  assert.equal(r.filesScanned, 0)
})
