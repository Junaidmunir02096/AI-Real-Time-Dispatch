import assert from 'node:assert/strict'
import test from 'node:test'
import { haversineDistanceKm, predictEtaWithFallback } from '../src/services/ml-eta-client.js'

test('haversineDistanceKm returns positive distance between two coordinates', () => {
  const distance = haversineDistanceKm(31.5204, 74.3587, 31.4697, 74.2728)
  assert.ok(distance > 5 && distance < 15, `expected ~10km, got ${distance}`)
})

test('predictEtaWithFallback returns deterministic fallback when ML_SERVICE_URL is unset', async () => {
  const previousUrl = process.env.ML_SERVICE_URL
  delete process.env.ML_SERVICE_URL
  try {
    const result = await predictEtaWithFallback({
      distanceKm: 8.5,
      driverActiveOrders: 2,
      orderPriority: 'high',
      hourOfDay: 18,
      isWeekend: false,
      vehicleType: 'motorcycle',
      fallbackMinutes: 26,
    })
    assert.equal(result.source, 'deterministic_fallback')
    assert.equal(result.estimatedDeliveryMinutes, 26)
    assert.equal(result.modelVersion, 'rule-based-deadline-v1')
  } finally {
    if (previousUrl !== undefined) process.env.ML_SERVICE_URL = previousUrl
  }
})

test('predictEtaWithFallback falls back gracefully when ML service is unreachable', async () => {
  const previousUrl = process.env.ML_SERVICE_URL
  const previousTimeout = process.env.ML_SERVICE_TIMEOUT_MS
  process.env.ML_SERVICE_URL = 'http://127.0.0.1:59999'
  process.env.ML_SERVICE_TIMEOUT_MS = '300'
  try {
    const result = await predictEtaWithFallback({
      distanceKm: 6.2,
      driverActiveOrders: 1,
      orderPriority: 'normal',
      hourOfDay: 11,
      isWeekend: false,
      vehicleType: 'van',
      fallbackMinutes: 22,
    })
    assert.equal(result.source, 'deterministic_fallback')
    assert.equal(result.estimatedDeliveryMinutes, 22)
    assert.equal(result.method, 'rule-based-deadline-v1')
  } finally {
    if (previousUrl === undefined) delete process.env.ML_SERVICE_URL
    else process.env.ML_SERVICE_URL = previousUrl
    if (previousTimeout === undefined) delete process.env.ML_SERVICE_TIMEOUT_MS
    else process.env.ML_SERVICE_TIMEOUT_MS = previousTimeout
  }
})
