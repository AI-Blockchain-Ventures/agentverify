// The dashboard "Safe to ship?" verdict must match the `agentverify ship` CLI rule.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { transformSync } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const source = readFileSync(path.join(__dirname, '..', 'src', 'lib', 'safeToShip.ts'), 'utf8')
const { code } = transformSync(source, { loader: 'ts', format: 'esm', target: 'node20' })
const { shipReport } = await import('data:text/javascript;base64,' + Buffer.from(code, 'utf8').toString('base64'))

const scan = (file, verdict, findings = []) => ({ file, verdict, findings })
const f = (severity, title = `${severity} issue`) => ({ severity, title })

// safe: verified files, only minor notes
let r = shipReport([scan('a.ts', 'VERIFIED'), scan('b.ts', 'VERIFIED', [f('low'), f('medium')])])
assert.equal(r.safe, true)
assert.equal(r.filesScanned, 2)
assert.equal(r.blockers.length, 0)
assert.equal(r.warnings.length, 2)

// a high finding blocks
r = shipReport([scan('server.ts', 'NOT_VERIFIED', [f('high', 'hardcoded API key')])])
assert.equal(r.safe, false)
assert.equal(r.blockers[0].title, 'hardcoded API key')

// verdict spacing/casing variants are all treated as failure
for (const v of ['NOT_VERIFIED', 'NOT VERIFIED', 'not verified']) {
  assert.equal(shipReport([scan('x.json', v, [])]).safe, false, `verdict "${v}" must block`)
}

// NOT_VERIFIED with no serious finding still blocks, as "did not pass the security check"
r = shipReport([scan('weird.json', 'NOT_VERIFIED', [f('low')])])
assert.equal(r.safe, false)
assert.equal(r.blockers.length, 1)
assert.equal(r.blockers[0].title, 'did not pass the security check')

// NOT_ASSESSED alone does not block
assert.equal(shipReport([scan('notes.md', 'NOT_ASSESSED')]).safe, true)

// blockers sorted most severe first
r = shipReport([scan('a.ts', 'NOT_VERIFIED', [f('high'), f('critical')])])
assert.deepEqual(r.blockers.map(b => b.severity), ['critical', 'high'])

// legacy string findings carry no severity and don't crash
r = shipReport([scan('c.ts', 'VERIFIED', ['some old finding'])])
assert.equal(r.safe, true)

console.log('safeToShip.test.mjs: all assertions passed')
