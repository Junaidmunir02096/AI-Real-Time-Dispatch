import assert from 'node:assert/strict'
import test from 'node:test'
import { optimizeRoute, RouteOptimizationError, type RouteOrderInput } from '../src/services/route-optimizer.js'

const origin = { latitude: 29.39, longitude: 71.68, label: 'Driver' }

const order = (overrides: Partial<RouteOrderInput> = {}): RouteOrderInput => ({
  assignmentId: 'assignment-1',
  dropoff: { latitude: 29.38, longitude: 71.67 },
  dropoffLabel: 'Drop-off',
  orderId: 'order-1',
  pickup: { latitude: 29.40, longitude: 71.69 },
  pickupLabel: 'Pickup',
  promisedDeliveryAt: null,
  referenceCode: 'ORD-1',
  status: 'assigned',
  ...overrides,
})

test('preserves pickup-before-dropoff precedence and reports route metrics', () => {
  const result = optimizeRoute(origin, [order()], 2, new Date('2026-10-30T10:00:00Z'))
  assert.deepEqual(result.stops.map((stop) => stop.kind), ['pickup', 'dropoff'])
  assert.equal(result.stops[0]?.sequence, 1)
  assert.equal(result.stops[1]?.sequence, 2)
  assert.ok(result.distanceKm > 0)
  assert.ok(result.durationMinutes > 0)
})

test('continues a route with in-transit orders without adding a second pickup', () => {
  const result = optimizeRoute(origin, [order({ status: 'in_transit' })], 1)
  assert.deepEqual(result.stops.map((stop) => stop.kind), ['dropoff'])
})

test('rejects invalid coordinates and capacity violations', () => {
  assert.throws(() => optimizeRoute(origin, [order({ pickup: { latitude: 200, longitude: 71.69 } })], 2), (error: unknown) => error instanceof RouteOptimizationError && error.code === 'INVALID_COORDINATES')
  assert.throws(() => optimizeRoute(origin, [order(), order({ assignmentId: 'assignment-2', orderId: 'order-2' })], 1), (error: unknown) => error instanceof RouteOptimizationError && error.code === 'CAPACITY_CONSTRAINT')
})

test('counts delivery deadline violations without breaking precedence', () => {
  const result = optimizeRoute(origin, [order({ promisedDeliveryAt: new Date('2026-10-30T09:00:00Z') })], 1, new Date('2026-10-30T10:00:00Z'))
  assert.equal(result.deadlineViolationCount, 1)
  assert.deepEqual(result.stops.map((stop) => stop.kind), ['pickup', 'dropoff'])
})
