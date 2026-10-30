import assert from 'node:assert/strict'
import test from 'node:test'
import { predictDelayRisk } from '../src/services/delay-risk-engine.js'

const now = new Date('2026-10-30T10:00:00.000Z')

test('classifies an on-time delivery with a transparent low-risk result', () => {
  const result = predictDelayRisk({ orderId: '1', referenceCode: 'DQ-1', status: 'in_transit', deadlineAt: new Date('2026-10-30T12:00:00Z'), estimatedDeliveryMinutes: 45, now })
  assert.equal(result.riskLevel, 'low')
  assert.equal(result.method, 'rule-based-deadline-v1')
  assert.match(result.explanation, /buffer/)
})

test('classifies a late forecast as high risk without probability language', () => {
  const result = predictDelayRisk({ orderId: '2', referenceCode: 'DQ-2', status: 'assigned', deadlineAt: new Date('2026-10-30T10:30:00Z'), estimatedDeliveryMinutes: 45, now })
  assert.equal(result.riskLevel, 'high')
  assert.match(result.suggestedAction, /dispatcher/)
  assert.doesNotMatch(result.explanation, /confidence|probability/i)
})

test('returns unavailable when required data is missing or invalid', () => {
  const missing = predictDelayRisk({ orderId: '3', referenceCode: 'DQ-3', status: 'assigned', deadlineAt: null, estimatedDeliveryMinutes: 20, now })
  const invalid = predictDelayRisk({ orderId: '4', referenceCode: 'DQ-4', status: 'assigned', deadlineAt: new Date('2026-10-30T12:00:00Z'), estimatedDeliveryMinutes: Number.NaN, now })
  const invalidTimestamp = predictDelayRisk({ orderId: '5', referenceCode: 'DQ-5', status: 'assigned', deadlineAt: new Date('not-a-date'), estimatedDeliveryMinutes: 20, now })
  assert.equal(missing.riskLevel, 'unavailable')
  assert.equal(invalid.riskLevel, 'unavailable')
  assert.equal(invalidTimestamp.riskLevel, 'unavailable')
  assert.match(missing.suggestedAction, /valid deadline/)
})
