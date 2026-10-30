import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluateGuardedDispatch } from '../src/services/guarded-dispatch-engine.js'

const now = new Date('2026-10-30T10:00:00Z')
const order = {
  orderId: 'order-1',
  referenceCode: 'DQ-1',
  priority: 'normal' as const,
  pickupLatitude: 31.52,
  pickupLongitude: 74.35,
  promisedDeliveryAt: new Date('2026-10-30T12:00:00Z'),
  estimatedDeliveryMinutes: 20,
}
const rules = { maxPickupEtaMinutes: 45, maxActiveOrders: 3, locationFreshnessSeconds: 300 }

test('selects the lowest ranked eligible driver', () => {
  const result = evaluateGuardedDispatch(order, [
    { driverId: 'driver-slow', name: 'Slow', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.50, locationLongitude: 74.30, locationRecordedAt: now },
    { driverId: 'driver-near', name: 'Near', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: now },
  ], rules, now)
  assert.equal(result.eligible, true)
  assert.equal(result.candidates[0]?.driverId, 'driver-near')
  assert.deepEqual(result.candidates[0]?.reasons, ['fresh_location', 'within_capacity', 'within_pickup_eta', 'deadline_safe'])
})

test('rejects stale, over-capacity, and deadline-unsafe drivers', () => {
  const result = evaluateGuardedDispatch(order, [
    { driverId: 'stale', name: 'Stale', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: new Date('2026-10-30T09:00:00Z') },
    { driverId: 'busy', name: 'Busy', status: 'available', isActive: true, isOnDuty: true, capacity: 1, activeOrderCount: 1, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: now },
  ], rules, now)
  assert.equal(result.eligible, false)
  assert.match(result.reason, /No driver/)
})

test('escalates orders without a deadline or pickup coordinates', () => {
  assert.equal(evaluateGuardedDispatch({ ...order, promisedDeliveryAt: null }, [], rules, now).eligible, false)
  assert.equal(evaluateGuardedDispatch({ ...order, pickupLatitude: null }, [], rules, now).eligible, false)
})
