// Stripe webhook signature verification, including the replay-window (timestamp tolerance) check.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHmac } from 'node:crypto'
import { verifyStripeSignature, STRIPE_SIGNATURE_TOLERANCE_SECONDS } from '../dist/billing.mjs'

const SECRET = 'whsec_test_secret'
const BODY = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' })

function header(tsSeconds, body = BODY, secret = SECRET) {
  const sig = createHmac('sha256', secret).update(`${tsSeconds}.${body}`).digest('hex')
  return `t=${tsSeconds},v1=${sig}`
}

const nowMs = 1_700_000_000_000
const nowSec = Math.floor(nowMs / 1000)

test('accepts a fresh, correctly signed webhook', async () => {
  assert.equal(await verifyStripeSignature(BODY, header(nowSec), SECRET, nowMs), true)
})

test('rejects a stale timestamp even when the HMAC is valid (replay)', async () => {
  const old = nowSec - STRIPE_SIGNATURE_TOLERANCE_SECONDS - 1
  assert.equal(await verifyStripeSignature(BODY, header(old), SECRET, nowMs), false)
})

test('rejects a timestamp too far in the future', async () => {
  const future = nowSec + STRIPE_SIGNATURE_TOLERANCE_SECONDS + 1
  assert.equal(await verifyStripeSignature(BODY, header(future), SECRET, nowMs), false)
})

test('accepts a timestamp right at the edge of the window', async () => {
  const edge = nowSec - STRIPE_SIGNATURE_TOLERANCE_SECONDS
  assert.equal(await verifyStripeSignature(BODY, header(edge), SECRET, nowMs), true)
})

test('rejects a wrong signature', async () => {
  const bad = `t=${nowSec},v1=${'0'.repeat(64)}`
  assert.equal(await verifyStripeSignature(BODY, bad, SECRET, nowMs), false)
})

test('rejects a tampered body', async () => {
  assert.equal(await verifyStripeSignature(BODY + ' ', header(nowSec), SECRET, nowMs), false)
})

test('rejects missing header or secret', async () => {
  assert.equal(await verifyStripeSignature(BODY, null, SECRET, nowMs), false)
  assert.equal(await verifyStripeSignature(BODY, header(nowSec), undefined, nowMs), false)
})

test('rejects a non-numeric timestamp', async () => {
  const sig = createHmac('sha256', SECRET).update(`notanumber.${BODY}`).digest('hex')
  assert.equal(await verifyStripeSignature(BODY, `t=notanumber,v1=${sig}`, SECRET, nowMs), false)
})
