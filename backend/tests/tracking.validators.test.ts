import assert from 'node:assert/strict'
import test from 'node:test'
import { trackingTokenBodySchema, trackingTokenParamsSchema } from '../src/validators/tracking.validators.js'

test('accepts opaque tracking tokens and bounded expiry', () => {
  const token = 'A'.repeat(43)
  assert.equal(trackingTokenParamsSchema.parse({ token }).token, token)
  assert.equal(trackingTokenBodySchema.parse({ expiresInDays: 30 }).expiresInDays, 30)
})

test('rejects short or malformed tracking tokens', () => {
  assert.throws(() => trackingTokenParamsSchema.parse({ token: 'order-123' }))
  assert.throws(() => trackingTokenParamsSchema.parse({ token: 'A'.repeat(43) + '.' }))
})

test('rejects tracking-link expiry outside the supported range', () => {
  assert.throws(() => trackingTokenBodySchema.parse({ expiresInDays: 0 }))
  assert.throws(() => trackingTokenBodySchema.parse({ expiresInDays: 91 }))
})
