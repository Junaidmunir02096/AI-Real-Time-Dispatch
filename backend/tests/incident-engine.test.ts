import assert from 'node:assert/strict'
import test from 'node:test'
import { detectDispatchIncidents } from '../src/services/incident-engine.js'

const base = { now: new Date('2026-10-30T12:00:00Z'), drivers: [], orders: [] }

test('detects stale GPS and offline driver incidents without duplicate fingerprints', () => {
  const incidents = detectDispatchIncidents({
    ...base,
    drivers: [{ driverId: 'd1', driverName: 'A', capacity: 2, isOnDuty: true, status: 'offline', locationReceivedAt: new Date('2026-10-30T11:00:00Z'), activeOrderIds: ['o1'] }],
    orders: [{ orderId: 'o1', referenceCode: 'DQ-1', assignedDriverId: 'd1', deadlineAt: null, estimatedDeliveryMinutes: 20, failureCount24h: 0, isPickedUp: false, status: 'assigned' }],
  })
  assert.deepEqual(incidents.map((incident) => incident.fingerprint), ['stale_gps:d1', 'driver_offline:d1'])
  assert.equal(incidents[1]?.recommendations.some((recommendation) => recommendation.action === 'reassign_unpicked'), true)
})

test('detects deadline risk and repeated failures', () => {
  const incidents = detectDispatchIncidents({
    ...base,
    orders: [{ orderId: 'o1', referenceCode: 'DQ-1', assignedDriverId: null, deadlineAt: new Date('2026-10-30T12:10:00Z'), estimatedDeliveryMinutes: 20, failureCount24h: 2, isPickedUp: false, status: 'assigned' }],
  })
  assert.deepEqual(incidents.map((incident) => incident.type), ['deadline_risk', 'repeated_failures'])
})

test('never recommends reassignment for an order already picked up', () => {
  const incidents = detectDispatchIncidents({
    ...base,
    drivers: [{ driverId: 'd1', driverName: 'A', capacity: 2, isOnDuty: false, status: 'offline', locationReceivedAt: null, activeOrderIds: ['o1'] }],
    orders: [{ orderId: 'o1', referenceCode: 'DQ-1', assignedDriverId: 'd1', deadlineAt: null, estimatedDeliveryMinutes: 20, failureCount24h: 0, isPickedUp: true, status: 'in_transit' }],
  })
  assert.equal(incidents.find((incident) => incident.type === 'driver_offline')?.recommendations.some((recommendation) => recommendation.action === 'reassign_unpicked'), false)
})

test('detects routing fallback and rejected assignments', () => {
  const incidents = detectDispatchIncidents({ ...base, routingAvailable: false, assignmentRejectedOrderIds: ['o1'] })
  assert.deepEqual(incidents.map((incident) => incident.type), ['assignment_rejected', 'routing_unavailable'])
})
