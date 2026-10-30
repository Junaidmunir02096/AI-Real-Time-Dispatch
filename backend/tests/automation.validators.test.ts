import assert from 'node:assert/strict'
import test from 'node:test'
import { automationEventBodySchema, automationPolicyBodySchema } from '../src/validators/automation.validators.js'

test('automation policy defaults retry limit and rejects unknown fields', () => {
  assert.deepEqual(
    automationPolicyBodySchema.parse({ mode: 'recommend' }),
    { mode: 'recommend', maxRetries: 3, maxPickupEtaMinutes: 45, maxActiveOrders: 3, locationFreshnessSeconds: 300 },
  )
  assert.throws(() => automationPolicyBodySchema.parse({ mode: 'auto', unexpected: true }))
})

test('automation event requires a stable key and bounded reason', () => {
  const parsed = automationEventBodySchema.parse({
    workflow: 'offline_driver_detection',
    eventKey: 'driver:123:offline:2026-10-30T12:00:00Z',
    triggerReason: 'No location update received within the configured threshold.',
  })
  assert.equal(parsed.shouldFail, false)
  assert.throws(() => automationEventBodySchema.parse({
    workflow: 'offline_driver_detection',
    eventKey: '',
    triggerReason: 'offline',
  }))
})
