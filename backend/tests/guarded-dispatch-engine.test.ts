import assert from 'node:assert/strict'
import test from 'node:test'
import { DISPATCH_POLICY_VERSIONS, evaluateGuardedDispatch } from '../src/services/guarded-dispatch-engine.js'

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

test('selects the lowest ranked eligible driver for both policies', () => {
  const result = evaluateGuardedDispatch(order, [
    { driverId: 'driver-slow', name: 'Slow', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.50, locationLongitude: 74.30, locationRecordedAt: now },
    { driverId: 'driver-near', name: 'Near', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: now },
  ], rules, now)
  assert.equal(result.eligible, true)
  assert.equal(result.candidates[0]?.driverId, 'driver-near')
  assert.equal(result.policies.nearestEligible.candidates[0]?.driverId, 'driver-near')
  assert.equal(result.policies.workloadAware.candidates[0]?.driverId, 'driver-near')
  assert.equal(result.policies.nearestEligible.policyVersion, DISPATCH_POLICY_VERSIONS.nearestEligible)
  assert.equal(result.policies.workloadAware.policyVersion, DISPATCH_POLICY_VERSIONS.workloadAware)
  assert.deepEqual(result.candidates[0]?.reasons, ['fresh_location', 'within_capacity', 'within_pickup_eta', 'deadline_safe'])
})

test('ranks the nearest and workload-aware policies independently over the same eligible set', () => {
  const result = evaluateGuardedDispatch(order, [
    { driverId: 'driver-near-busy', name: 'Near Busy', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 2, locationLatitude: 31.528, locationLongitude: 74.35, locationRecordedAt: now },
    { driverId: 'driver-farther-idle', name: 'Farther Idle', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.547, locationLongitude: 74.35, locationRecordedAt: now },
  ], rules, now)

  assert.deepEqual(result.policies.nearestEligible.candidates.map((candidate) => candidate.driverId), ['driver-near-busy', 'driver-farther-idle'])
  assert.deepEqual(result.policies.workloadAware.candidates.map((candidate) => candidate.driverId), ['driver-farther-idle', 'driver-near-busy'])
  assert.equal(result.candidates[0]?.driverId, 'driver-farther-idle')

  const nearCandidate = result.policies.nearestEligible.candidates[0]
  assert.equal(nearCandidate?.pickupEtaMinutes, 2)
  assert.equal(nearCandidate?.activeOrderCount, 2)
  assert.equal(nearCandidate?.capacity, 3)
  assert.equal(nearCandidate?.score, 12)
  assert.equal(nearCandidate?.locationAgeSeconds, 0)
  assert.ok((nearCandidate?.distanceKm ?? 0) > 0)
})

test('rejects stale, over-capacity, pickup-ETA, and deadline-unsafe drivers without ranking them', () => {
  const result = evaluateGuardedDispatch(order, [
    { driverId: 'stale', name: 'Stale', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: new Date('2026-10-30T09:00:00Z') },
    { driverId: 'busy', name: 'Busy', status: 'available', isActive: true, isOnDuty: true, capacity: 1, activeOrderCount: 1, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: now },
    { driverId: 'far', name: 'Far', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 32.02, locationLongitude: 74.35, locationRecordedAt: now },
  ], rules, now)

  assert.equal(result.eligible, false)
  assert.equal(result.candidates.length, 0)
  assert.equal(result.policies.nearestEligible.candidates.length, 0)
  assert.equal(result.policies.workloadAware.candidates.length, 0)

  const reasonsFor = (driverId: string) => result.ineligibleDrivers.find((driver) => driver.driverId === driverId)?.reasons
  assert.deepEqual(reasonsFor('stale'), ['location_stale'])
  assert.deepEqual(reasonsFor('busy'), ['capacity_or_workload_limit'])
  assert.deepEqual(reasonsFor('far'), ['pickup_eta_exceeds_policy'])

  const nearDriver = { driverId: 'near', name: 'Near', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: now }
  const tightDeadline = evaluateGuardedDispatch({ ...order, promisedDeliveryAt: new Date('2026-10-30T10:10:00Z') }, [nearDriver], rules, now)
  assert.equal(tightDeadline.eligible, false)
  assert.deepEqual(tightDeadline.ineligibleDrivers[0]?.reasons, ['deadline_forecast_exceeds_promise'])
})

test('escalates orders without a deadline or pickup coordinates with empty policy rankings', () => {
  const missingDeadline = evaluateGuardedDispatch({ ...order, promisedDeliveryAt: null }, [], rules, now)
  const missingPickup = evaluateGuardedDispatch({ ...order, pickupLatitude: null }, [], rules, now)
  assert.equal(missingDeadline.eligible, false)
  assert.equal(missingPickup.eligible, false)
  assert.equal(missingDeadline.policies.nearestEligible.candidates.length, 0)
  assert.equal(missingDeadline.policies.workloadAware.candidates.length, 0)
  assert.equal(missingPickup.policies.nearestEligible.candidates.length, 0)
  assert.equal(missingPickup.policies.workloadAware.candidates.length, 0)
})

test('breaks ranking ties deterministically by driver id', () => {
  const result = evaluateGuardedDispatch(order, [
    { driverId: 'driver-b', name: 'Driver B', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: now },
    { driverId: 'driver-a', name: 'Driver A', status: 'available', isActive: true, isOnDuty: true, capacity: 3, activeOrderCount: 0, locationLatitude: 31.519, locationLongitude: 74.349, locationRecordedAt: now },
  ], rules, now)

  assert.deepEqual(result.policies.nearestEligible.candidates.map((candidate) => candidate.driverId), ['driver-a', 'driver-b'])
  assert.deepEqual(result.policies.workloadAware.candidates.map((candidate) => candidate.driverId), ['driver-a', 'driver-b'])
})
