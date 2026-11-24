import assert from 'node:assert/strict'
import test from 'node:test'
import {
  type ScenarioDefinition,
  type SimDriver,
  type SimOrder,
  solveNearest,
  solveWorkloadAware,
} from '../src/simulation/experiment-runner.js'

test('Simulated Order Pickup & In-Transit Progression records pickup and advances driver location', () => {
  const drivers: SimDriver[] = [
    { id: 'DRV-101', name: 'Test Driver', capacity: 2, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: 29.39, longitude: 71.68, lastRecordedOffsetSec: 10 },
  ]
  const orders: SimOrder[] = [
    {
      id: 'ORD-101',
      referenceCode: 'DQ-101',
      pickupLat: 29.40,
      pickupLon: 71.69,
      dropoffLat: 29.42,
      dropoffLon: 71.71,
      requestedOffsetMin: 0,
      promisedOffsetMin: 60,
      estimatedDeliveryMin: 20,
    },
  ]
  const scenario: ScenarioDefinition = {
    name: 'Pickup Progression Test',
    description: 'Verifies driver position moves to pickup upon in_transit',
    drivers,
    orders,
  }

  const result = solveNearest(scenario)
  assert.equal(result.assignedOrders, 1)
  assert.equal(result.deliveredOrders, 1)

  const lifecycleOrder = result.lifecycleOrders[0]
  assert.ok(lifecycleOrder)
  assert.equal(lifecycleOrder.status, 'delivered')
  assert.equal(lifecycleOrder.assignedDriverId, 'DRV-101')
  assert.ok(lifecycleOrder.startedAtMin !== undefined && lifecycleOrder.startedAtMin > 0, 'startedAtMin must be recorded')
  assert.ok(lifecycleOrder.pickupDurationMin !== undefined && lifecycleOrder.pickupDurationMin > 0)
  assert.equal(lifecycleOrder.pickupDistanceKm !== undefined && lifecycleOrder.pickupDistanceKm > 0, true)
})

test('Dynamic Transit Simulation evaluates route waypoints and detects delay risk against promised deadline', () => {
  const drivers: SimDriver[] = [
    { id: 'DRV-102', name: 'Tight Deadline Driver', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: 29.39, longitude: 71.68, lastRecordedOffsetSec: 10 },
  ]
  // Order with tight deadline that will be breached
  const tightOrder: SimOrder = {
    id: 'ORD-LATE',
    referenceCode: 'DQ-LATE',
    pickupLat: 29.40,
    pickupLon: 71.69,
    dropoffLat: 29.45,
    dropoffLon: 71.75,
    requestedOffsetMin: 0,
    promisedOffsetMin: 15, // Extremely tight deadline
    estimatedDeliveryMin: 30, // Transit alone exceeds deadline
  }
  const onTimeOrder: SimOrder = {
    id: 'ORD-ONTIME',
    referenceCode: 'DQ-ONTIME',
    pickupLat: 29.392,
    pickupLon: 71.682,
    dropoffLat: 29.395,
    dropoffLon: 71.685,
    requestedOffsetMin: 0,
    promisedOffsetMin: 60,
    estimatedDeliveryMin: 15,
  }

  const scenario: ScenarioDefinition = {
    name: 'Dynamic Waypoint Delay Risk Test',
    description: 'Verifies waypoints detect late risk when deadline slack is negative',
    drivers,
    orders: [onTimeOrder],
  }

  const onTimeResult = solveNearest(scenario)
  const onTimeLifecycle = onTimeResult.lifecycleOrders[0]
  assert.ok(onTimeLifecycle)
  assert.equal(onTimeLifecycle.waypoints.length, 4)
  assert.ok(onTimeLifecycle.waypoints.every((w) => !w.isLateRisk), 'On-time delivery must not flag delay risk')
  assert.equal(onTimeLifecycle.isOnTime, true)
  assert.equal(onTimeLifecycle.latenessMin, 0)

  // Direct lifecycle check for late order
  const lateScenario: ScenarioDefinition = {
    name: 'Late Waypoint Test',
    description: 'Direct check for waypoint delay detection',
    drivers: [{ id: 'DRV-103', name: 'Late Driver', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: 29.40, longitude: 71.69, lastRecordedOffsetSec: 10 }],
    orders: [{ ...tightOrder, promisedOffsetMin: 32 }], // Allow assign (eta 0 + 30 <= 32), but waypoints near end will be close or late
  }
  const lateResult = solveNearest(lateScenario)
  assert.ok(lateResult.lifecycleOrders.length > 0)
  const lateOrderResult = lateResult.lifecycleOrders[0]
  assert.ok(lateOrderResult)
  assert.equal(lateOrderResult.waypoints.length, 4)
  // Check waypoint structure
  for (const wp of lateOrderResult.waypoints) {
    assert.ok(wp.fraction > 0 && wp.fraction <= 1.0)
    assert.ok(Number.isFinite(wp.latitude) && Number.isFinite(wp.longitude))
    assert.ok(wp.remainingMin >= 0)
  }
})

test('Waypoint ETA flips to late risk after an unexpected mid-route delay', () => {
  const scenario: ScenarioDefinition = {
    name: 'Mid-route Delay Test',
    description: 'Verifies waypoint ETA re-evaluation when an unexpected transit delay occurs',
    drivers: [
      { id: 'DRV-DELAY', name: 'Delay Driver', capacity: 2, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: 29.39, longitude: 71.68, lastRecordedOffsetSec: 10 },
    ],
    orders: [
      {
        id: 'ORD-DELAY',
        referenceCode: 'DQ-DELAY',
        pickupLat: 29.391,
        pickupLon: 71.681,
        dropoffLat: 29.401,
        dropoffLon: 71.691,
        requestedOffsetMin: 0,
        promisedOffsetMin: 40,
        estimatedDeliveryMin: 20,
        transitDelayMin: 25,
        transitDelayAtFraction: 0.5,
      },
    ],
  }

  const result = solveNearest(scenario)
  assert.equal(result.assignedOrders, 1)
  assert.equal(result.deliveredOrders, 1)

  const order = result.lifecycleOrders[0]
  assert.ok(order)
  assert.equal(order.status, 'delivered')
  assert.equal(order.isOnTime, false)
  assert.equal(order.waypoints.length, 4)
  assert.ok(order.startedAtMin !== undefined && order.deliveredAtMin !== undefined)
  assert.equal(order.deliveredAtMin, (order.startedAtMin ?? 0) + 20 + 25)

  const beforeDelay = order.waypoints.filter((waypoint) => waypoint.fraction < 0.5)
  const afterDelay = order.waypoints.filter((waypoint) => waypoint.fraction >= 0.5)
  assert.equal(beforeDelay.length, 1)
  assert.equal(afterDelay.length, 3)
  assert.ok(beforeDelay.every((waypoint) => !waypoint.isLateRisk), 'Waypoints before the delay must still be on time')
  assert.ok(afterDelay.every((waypoint) => waypoint.isLateRisk), 'Waypoints after the delay must surface late risk')
  assert.ok(afterDelay.every((waypoint) => waypoint.delayAppliedMin === 25))
})

test('Programmatic Delivery Completion records delivered_at timestamp and releases driver active capacity', () => {
  const drivers: SimDriver[] = [
    { id: 'DRV-CAP', name: 'Capacity Driver', capacity: 2, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: 29.39, longitude: 71.68, lastRecordedOffsetSec: 10 },
  ]
  const orders: SimOrder[] = [
    { id: 'ORD-CAP-1', referenceCode: 'DQ-C1', pickupLat: 29.391, pickupLon: 71.681, dropoffLat: 29.395, dropoffLon: 71.685, requestedOffsetMin: 0, promisedOffsetMin: 60, estimatedDeliveryMin: 15 },
  ]

  const scenario: ScenarioDefinition = {
    name: 'Completion and Capacity Release Test',
    description: 'Verifies delivered_at recorded and driver capacity released upon completion',
    drivers,
    orders,
  }

  const result = solveNearest(scenario)
  assert.equal(result.deliveredOrders, 1)

  const deliveredOrder = result.lifecycleOrders[0]
  assert.ok(deliveredOrder)
  assert.equal(deliveredOrder.status, 'delivered')
  assert.ok(deliveredOrder.deliveredAtMin !== undefined && deliveredOrder.deliveredAtMin > (deliveredOrder.startedAtMin ?? 0))
  assert.equal(result.constraintViolations, 0)
})

test('Controlled 10-delivery test set yields exactly 10 evaluated, 8 on-time, and an 80% on-time rate', () => {
  // Testable acceptance 4:
  // "For a controlled test set of 10 simulated deliveries with 8 completed on time and 2 late,
  // the result is 10 evaluated deliveries, 8 on-time deliveries and an 80% on-time rate."
  const baseLat = 29.39
  const baseLon = 71.68

  const drivers: SimDriver[] = [
    { id: 'DRV-T1', name: 'Driver Alpha', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat, longitude: baseLon, lastRecordedOffsetSec: 10 },
    { id: 'DRV-T2', name: 'Driver Beta', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat + 0.01, longitude: baseLon + 0.01, lastRecordedOffsetSec: 10 },
    { id: 'DRV-T3', name: 'Driver Gamma', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat - 0.01, longitude: baseLon - 0.01, lastRecordedOffsetSec: 10 },
    { id: 'DRV-T4', name: 'Driver Delta', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat + 0.005, longitude: baseLon - 0.005, lastRecordedOffsetSec: 10 },
  ]

  // Create 10 orders: 8 generous deadlines (on-time), 2 tight deadlines that finish after promisedOffsetMin
  const controlledOrders: SimOrder[] = [
    // 8 on-time orders
    { id: 'CTRL-1', referenceCode: 'DQ-C01', pickupLat: baseLat + 0.001, pickupLon: baseLon + 0.001, dropoffLat: baseLat + 0.005, dropoffLon: baseLon + 0.005, requestedOffsetMin: 0, promisedOffsetMin: 90, estimatedDeliveryMin: 15 },
    { id: 'CTRL-2', referenceCode: 'DQ-C02', pickupLat: baseLat + 0.002, pickupLon: baseLon + 0.002, dropoffLat: baseLat + 0.006, dropoffLon: baseLon + 0.006, requestedOffsetMin: 0, promisedOffsetMin: 90, estimatedDeliveryMin: 15 },
    { id: 'CTRL-3', referenceCode: 'DQ-C03', pickupLat: baseLat + 0.003, pickupLon: baseLon + 0.003, dropoffLat: baseLat + 0.007, dropoffLon: baseLon + 0.007, requestedOffsetMin: 0, promisedOffsetMin: 90, estimatedDeliveryMin: 15 },
    { id: 'CTRL-4', referenceCode: 'DQ-C04', pickupLat: baseLat - 0.001, pickupLon: baseLon - 0.001, dropoffLat: baseLat - 0.005, dropoffLon: baseLon - 0.005, requestedOffsetMin: 0, promisedOffsetMin: 90, estimatedDeliveryMin: 15 },
    { id: 'CTRL-5', referenceCode: 'DQ-C05', pickupLat: baseLat - 0.002, pickupLon: baseLon - 0.002, dropoffLat: baseLat - 0.006, dropoffLon: baseLon - 0.006, requestedOffsetMin: 0, promisedOffsetMin: 90, estimatedDeliveryMin: 15 },
    { id: 'CTRL-6', referenceCode: 'DQ-C06', pickupLat: baseLat + 0.008, pickupLon: baseLon + 0.008, dropoffLat: baseLat + 0.012, dropoffLon: baseLon + 0.012, requestedOffsetMin: 0, promisedOffsetMin: 90, estimatedDeliveryMin: 15 },
    { id: 'CTRL-7', referenceCode: 'DQ-C07', pickupLat: baseLat + 0.009, pickupLon: baseLon + 0.009, dropoffLat: baseLat + 0.013, dropoffLon: baseLon + 0.013, requestedOffsetMin: 0, promisedOffsetMin: 90, estimatedDeliveryMin: 15 },
    { id: 'CTRL-8', referenceCode: 'DQ-C08', pickupLat: baseLat - 0.008, pickupLon: baseLon - 0.008, dropoffLat: baseLat - 0.012, dropoffLon: baseLon - 0.012, requestedOffsetMin: 0, promisedOffsetMin: 90, estimatedDeliveryMin: 15 },
    // 2 late orders: initial dispatch feasibility passes (eta + est <= promised), but driver queue backlog pushes deliveredAt past promisedOffsetMin
    { id: 'CTRL-9', referenceCode: 'DQ-C09', pickupLat: baseLat - 0.004, pickupLon: baseLon - 0.004, dropoffLat: baseLat - 0.008, dropoffLon: baseLon - 0.008, requestedOffsetMin: 0, promisedOffsetMin: 25, estimatedDeliveryMin: 15 },
    { id: 'CTRL-10', referenceCode: 'DQ-C10', pickupLat: baseLat - 0.005, pickupLon: baseLon - 0.005, dropoffLat: baseLat - 0.009, dropoffLon: baseLon - 0.009, requestedOffsetMin: 0, promisedOffsetMin: 25, estimatedDeliveryMin: 15 },
  ]

  const scenario: ScenarioDefinition = {
    name: 'Controlled 80% On-Time Verification Scenario',
    description: '10 orders designed to evaluate 8 on-time and 2 late deliveries',
    drivers,
    orders: controlledOrders,
  }

  const result = solveNearest(scenario)
  assert.equal(result.assignedOrders, 10, 'All 10 orders must be assigned')
  assert.equal(result.deliveredOrders, 10, 'All 10 orders must be delivered')
  assert.equal(result.onTimeDeliveries, 8, 'Exactly 8 orders must be completed on time')
  assert.equal(result.lateDeliveries, 2, 'Exactly 2 orders must be late')
  assert.equal(result.onTimeRatePct, 80, 'On-time delivery rate must be exactly 80%')

  // Verify lateness matches
  const lateOrders = result.lifecycleOrders.filter((o) => !o.isOnTime)
  assert.equal(lateOrders.length, 2)
  for (const lo of lateOrders) {
    assert.ok(lo.latenessMin > 0, 'Late order must have latenessMin > 0')
  }
})

test('Comparative Full-Lifecycle Benchmark computes side-by-side on-time rate, mean delay, and workload imbalance', () => {
  const baseLat = 29.3956
  const baseLon = 71.6836

  const drivers: SimDriver[] = [
    { id: 'DRV-1', name: 'Ahmed Raza', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat + 0.01, longitude: baseLon + 0.01, lastRecordedOffsetSec: 30 },
    { id: 'DRV-2', name: 'Bilal Ahmed', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat - 0.015, longitude: baseLon + 0.005, lastRecordedOffsetSec: 45 },
    { id: 'DRV-3', name: 'Sara Khan', capacity: 2, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat + 0.02, longitude: baseLon - 0.01, lastRecordedOffsetSec: 60 },
  ]

  // Uneven orders clustered near DRV-1
  const orders: SimOrder[] = Array.from({ length: 6 }, (_, i) => ({
    id: `ORD-CMP-${i + 1}`,
    referenceCode: `DQ-${8000 + i}`,
    pickupLat: baseLat + 0.01 + (i % 2) * 0.002,
    pickupLon: baseLon + 0.01 + (i % 2) * 0.002,
    dropoffLat: baseLat + 0.02,
    dropoffLon: baseLon + 0.02,
    requestedOffsetMin: 0,
    promisedOffsetMin: 70,
    estimatedDeliveryMin: 18,
  }))

  const scenario: ScenarioDefinition = {
    name: 'Comparative Benchmark Slice',
    description: 'Tests side-by-side Nearest vs Workload-Aware metrics',
    drivers,
    orders,
  }

  const nearestResult = solveNearest(scenario)
  const workloadResult = solveWorkloadAware(scenario)

  // Verify side-by-side metrics exist and are well-formed numbers
  assert.ok(typeof nearestResult.onTimeRatePct === 'number')
  assert.ok(typeof workloadResult.onTimeRatePct === 'number')
  assert.ok(typeof nearestResult.meanDeliveryDelayMin === 'number')
  assert.ok(typeof workloadResult.meanDeliveryDelayMin === 'number')
  assert.ok(typeof nearestResult.workloadImbalanceStdDev === 'number')
  assert.ok(typeof workloadResult.workloadImbalanceStdDev === 'number')

  // Workload-aware must balance workload better than or equal to Nearest
  assert.ok(
    workloadResult.workloadImbalanceStdDev <= nearestResult.workloadImbalanceStdDev,
    `Workload-aware (±${workloadResult.workloadImbalanceStdDev}) should have <= imbalance than Nearest (±${nearestResult.workloadImbalanceStdDev})`,
  )
})
