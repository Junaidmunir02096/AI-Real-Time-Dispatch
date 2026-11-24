/**
 * DispatchIQ — Deterministic FYP Experiment & Benchmark Runner
 *
 * Implements the 8 seeded operational scenarios defined in docs/PHASE_24_FINAL_AUDIT.md
 * and evaluates:
 *   1. Nearest Eligible Driver baseline
 *   2. Workload-Aware Guarded Policy (DispatchIQ core heuristic)
 *   3. Disruption-Aware Recovery Policy
 *
 * All scenarios run on a fixed simulated clock and deterministic PRNG seed.
 * No production or live database state is modified.
 */

import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Seeded deterministic pseudo-random number generator (Mulberry32)
function createPrng(seed: number) {
  let s = seed
  return () => {
    s |= 0
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface SimDriver {
  id: string
  name: string
  capacity: number
  activeOrders: number
  isOnDuty: boolean
  isOnline: boolean
  latitude: number
  longitude: number
  lastRecordedOffsetSec: number
}

export interface SimOrder {
  id: string
  referenceCode: string
  pickupLat: number
  pickupLon: number
  dropoffLat: number
  dropoffLon: number
  requestedOffsetMin: number
  promisedOffsetMin: number
  estimatedDeliveryMin: number
  /** Unexpected transit delay applied during the route, in simulated minutes. */
  transitDelayMin?: number
  /** Route fraction at which the unexpected delay starts. Defaults to 0.5. */
  transitDelayAtFraction?: number
}

export interface SimWaypoint {
  fraction: number
  latitude: number
  longitude: number
  offsetMin: number
  remainingMin: number
  forecastDeliveryMin: number
  slackMin: number
  delayAppliedMin: number
  isLateRisk: boolean
}

export interface SimLifecycleOrder extends SimOrder {
  status: 'unassigned' | 'assigned' | 'in_transit' | 'delivered'
  assignedDriverId?: string
  assignedAtMin?: number
  startedAtMin?: number
  deliveredAtMin?: number
  pickupDistanceKm?: number
  transitDistanceKm?: number
  pickupDurationMin?: number
  transitDurationMin?: number
  waypoints: SimWaypoint[]
  latenessMin: number
  isOnTime: boolean
}

export interface ScenarioDefinition {
  name: string
  description: string
  drivers: SimDriver[]
  orders: SimOrder[]
  perturbation?: (step: number, drivers: SimDriver[], orders: SimOrder[]) => void
}

export interface PolicyResult {
  policyName: string
  scenarioName: string
  assignedOrders: number
  unassignedOrders: number
  deliveredOrders: number
  onTimeDeliveries: number
  lateDeliveries: number
  meanPickupEtaMin: number
  medianPickupEtaMin: number
  meanLatenessMin: number
  meanDeliveryDelayMin: number
  onTimeRatePct: number
  totalDistanceKm: number
  workloadImbalanceStdDev: number
  constraintViolations: number
  executionTimeMs: number
  lifecycleOrders: SimLifecycleOrder[]
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const SPEED_KMH = 30
const MAX_PICKUP_ETA_MIN = 45
const MAX_ACTIVE_ORDERS = 3
const STALE_FRESHNESS_SEC = 300

function cloneDrivers(drivers: readonly SimDriver[]): SimDriver[] {
  return drivers.map((d) => ({ ...d }))
}

function calculateStdDev(values: number[]): number {
  if (values.length <= 1) return 0
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length
  return Number(Math.sqrt(variance).toFixed(2))
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const current = sorted[mid] ?? 0
  const prev = sorted[mid - 1] ?? current
  return sorted.length % 2 !== 0 ? current : (prev + current) / 2
}

/**
 * Generic Deterministic Lifecycle Simulator
 * Simulates:
 *   1. Assignment step based on policy scoring
 *   2. Driver travel to pickup location (started_at timestamp recorded, order moves to in_transit)
 *   3. Dynamic transit with waypoint generation and delay-risk evaluation against promised deadline
 *   4. Programmatic delivery completion at drop-off (delivered_at timestamp recorded, order delivered, driver capacity released)
 */
function simulatePolicyLifecycle(
  scenario: ScenarioDefinition,
  policyName: string,
  rankScore: (driver: SimDriver, pickupEta: number, assignedCount: number) => number,
): PolicyResult {
  const start = performance.now()
  const drivers = cloneDrivers(scenario.drivers)
  const driverAssignedCount = new Map<string, number>(drivers.map((d) => [d.id, 0]))
  const driverAvailableTime = new Map<string, number>(drivers.map((d) => [d.id, 0]))
  const driverCurrentPos = new Map<string, { lat: number; lon: number }>(
    drivers.map((d) => [d.id, { lat: d.latitude, lon: d.longitude }])
  )
  const pickupEtas: number[] = []
  const latenessList: number[] = []
  const lifecycleOrders: SimLifecycleOrder[] = []
  let assignedCount = 0
  let unassignedCount = 0
  let totalDistance = 0
  let constraintViolations = 0

  for (let i = 0; i < scenario.orders.length; i++) {
    scenario.perturbation?.(i, drivers, scenario.orders)
    const order = scenario.orders[i]
    if (!order) continue

    const lifecycleOrder: SimLifecycleOrder = {
      ...order,
      status: 'unassigned',
      waypoints: [],
      latenessMin: 0,
      isOnTime: false,
    }

    let bestDriver: SimDriver | null = null
    let bestScore = Infinity
    let bestEta = Infinity
    let bestDistance = Infinity

    for (const d of drivers) {
      if (!d.isOnDuty || !d.isOnline) continue
      if (d.activeOrders >= Math.min(d.capacity, MAX_ACTIVE_ORDERS)) continue
      if (d.lastRecordedOffsetSec > STALE_FRESHNESS_SEC) continue

      const pos = driverCurrentPos.get(d.id) ?? { lat: d.latitude, lon: d.longitude }
      const dist = haversineKm(pos.lat, pos.lon, order.pickupLat, order.pickupLon)
      const eta = Math.ceil((dist / SPEED_KMH) * 60)
      if (eta > MAX_PICKUP_ETA_MIN) continue

      // Hard deadline safety
      const forecastDelivery = eta + order.estimatedDeliveryMin
      if (forecastDelivery > order.promisedOffsetMin) continue

      const score = rankScore(d, eta, driverAssignedCount.get(d.id) ?? 0)
      if (score < bestScore) {
        bestScore = score
        bestEta = eta
        bestDistance = dist
        bestDriver = d
      }
    }

    if (bestDriver) {
      bestDriver.activeOrders++
      driverAssignedCount.set(bestDriver.id, (driverAssignedCount.get(bestDriver.id) ?? 0) + 1)
      assignedCount++
      pickupEtas.push(bestEta)

      if (bestDriver.activeOrders > bestDriver.capacity) {
        constraintViolations++
      }

      // Step 1: Pickup Leg & In-Transit Progression
      // The driver can only start after both the order is requested and the
      // previous delivery has completed. This makes the simulated clock respect
      // request offsets instead of always starting at minute zero.
      const driverStartTime = Math.max(
        driverAvailableTime.get(bestDriver.id) ?? 0,
        order.requestedOffsetMin,
      )
      const pickupDurationMin = bestEta
      const startedAtMin = driverStartTime + pickupDurationMin
      lifecycleOrder.status = 'in_transit'
      lifecycleOrder.assignedDriverId = bestDriver.id
      lifecycleOrder.assignedAtMin = order.requestedOffsetMin
      lifecycleOrder.startedAtMin = startedAtMin
      lifecycleOrder.pickupDistanceKm = Number(bestDistance.toFixed(2))
      lifecycleOrder.pickupDurationMin = pickupDurationMin

      // Driver position advances to pickup coordinates
      bestDriver.latitude = order.pickupLat
      bestDriver.longitude = order.pickupLon

      // Step 2: Dynamic Transit Simulation & Waypoints (25%, 50%, 75%, 100%)
      const transitDist = haversineKm(order.pickupLat, order.pickupLon, order.dropoffLat, order.dropoffLon)
      const transitDurationMin = order.estimatedDeliveryMin
      const transitDelayMin = Math.max(0, order.transitDelayMin ?? 0)
      const delayAtFraction = Math.min(1, Math.max(0, order.transitDelayAtFraction ?? 0.5))
      lifecycleOrder.transitDistanceKm = Number(transitDist.toFixed(2))
      lifecycleOrder.transitDurationMin = transitDurationMin

      const waypoints: SimWaypoint[] = [0.25, 0.5, 0.75, 1.0].map((fraction) => {
        const lat = order.pickupLat + fraction * (order.dropoffLat - order.pickupLat)
        const lon = order.pickupLon + fraction * (order.dropoffLon - order.pickupLon)
        const delayAppliedMin = fraction >= delayAtFraction ? transitDelayMin : 0
        const offsetMin = startedAtMin + fraction * transitDurationMin + delayAppliedMin
        const remainingMin = (1 - fraction) * transitDurationMin
        const forecastDeliveryMin = offsetMin + remainingMin
        const slackMin = order.promisedOffsetMin - forecastDeliveryMin
        const isLateRisk = slackMin < 0

        return {
          fraction,
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lon.toFixed(6)),
          offsetMin: Math.round(offsetMin),
          remainingMin: Math.round(remainingMin),
          forecastDeliveryMin: Math.round(forecastDeliveryMin),
          slackMin: Math.round(slackMin),
          delayAppliedMin: Math.round(delayAppliedMin),
          isLateRisk,
        }
      })
      lifecycleOrder.waypoints = waypoints

      // Step 3: Drop-off Delivery Completion & Timestamp Recording
      const deliveredAtMin = startedAtMin + transitDurationMin + transitDelayMin
      lifecycleOrder.status = 'delivered'
      lifecycleOrder.deliveredAtMin = deliveredAtMin

      // Driver advances to drop-off location and releases its active capacity
      driverAvailableTime.set(bestDriver.id, deliveredAtMin)
      driverCurrentPos.set(bestDriver.id, { lat: order.dropoffLat, lon: order.dropoffLon })
      bestDriver.latitude = order.dropoffLat
      bestDriver.longitude = order.dropoffLon
      bestDriver.activeOrders = Math.max(0, bestDriver.activeOrders - 1)

      const lateness = Math.max(0, deliveredAtMin - order.promisedOffsetMin)
      const isOnTime = deliveredAtMin <= order.promisedOffsetMin
      lifecycleOrder.latenessMin = lateness
      lifecycleOrder.isOnTime = isOnTime
      latenessList.push(lateness)

      totalDistance += bestDistance + transitDist
    } else {
      unassignedCount++
      lifecycleOrder.status = 'unassigned'
    }

    lifecycleOrders.push(lifecycleOrder)
  }

  const duration = performance.now() - start
  const onTimeCount = latenessList.filter((l) => l === 0).length
  const lateCount = latenessList.length - onTimeCount
  const onTimeRate = latenessList.length > 0 ? Number(((onTimeCount / latenessList.length) * 100).toFixed(1)) : 100
  const meanLateness = latenessList.length ? Number((latenessList.reduce((a, b) => a + b, 0) / latenessList.length).toFixed(1)) : 0

  return {
    policyName,
    scenarioName: scenario.name,
    assignedOrders: assignedCount,
    unassignedOrders: unassignedCount,
    deliveredOrders: assignedCount,
    onTimeDeliveries: onTimeCount,
    lateDeliveries: lateCount,
    meanPickupEtaMin: pickupEtas.length ? Number((pickupEtas.reduce((a, b) => a + b, 0) / pickupEtas.length).toFixed(1)) : 0,
    medianPickupEtaMin: Number(median(pickupEtas).toFixed(1)),
    meanLatenessMin: meanLateness,
    meanDeliveryDelayMin: meanLateness,
    onTimeRatePct: onTimeRate,
    totalDistanceKm: Number(totalDistance.toFixed(1)),
    workloadImbalanceStdDev: calculateStdDev(drivers.map((d) => driverAssignedCount.get(d.id) ?? 0)),
    constraintViolations,
    executionTimeMs: Number(duration.toFixed(2)),
    lifecycleOrders,
  }
}

/**
 * Policy 1: Nearest Eligible Driver Baseline
 * Evaluates hard eligibility, then ranks solely by minimum pickup ETA.
 */
export function solveNearest(scenario: ScenarioDefinition): PolicyResult {
  return simulatePolicyLifecycle(scenario, 'Nearest Eligible', (_d, eta) => eta)
}

export function solveWorkloadAware(scenario: ScenarioDefinition): PolicyResult {
  return simulatePolicyLifecycle(scenario, 'Workload-Aware Guarded', (_d, eta, assignedCount) => eta + assignedCount * 5)
}

export function solveDisruptionRecovery(scenario: ScenarioDefinition): PolicyResult {
  return simulatePolicyLifecycle(scenario, 'Disruption Recovery', (d, eta, assignedCount) => {
    const capacityHeadroom = d.capacity - assignedCount
    return eta + assignedCount * 4 + (capacityHeadroom <= 1 ? 3 : 0)
  })
}

export { simulatePolicyLifecycle }

/**
 * Generate 8 Seeded Scenarios
 */
export function buildScenarios(): ScenarioDefinition[] {
  const prng = createPrng(0x5ca1ab1e)
  const baseLat = 29.3956
  const baseLon = 71.6836

  const standardDrivers: SimDriver[] = [
    { id: 'DRV-1', name: 'Ahmed Raza', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat + 0.01, longitude: baseLon + 0.01, lastRecordedOffsetSec: 30 },
    { id: 'DRV-2', name: 'Bilal Ahmed', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat - 0.015, longitude: baseLon + 0.005, lastRecordedOffsetSec: 45 },
    { id: 'DRV-3', name: 'Sara Khan', capacity: 2, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat + 0.02, longitude: baseLon - 0.01, lastRecordedOffsetSec: 60 },
    { id: 'DRV-4', name: 'Hamza Tariq', capacity: 3, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat - 0.005, longitude: baseLon - 0.02, lastRecordedOffsetSec: 15 },
    { id: 'DRV-5', name: 'Zainab Bibi', capacity: 2, activeOrders: 0, isOnDuty: true, isOnline: true, latitude: baseLat + 0.005, longitude: baseLon + 0.025, lastRecordedOffsetSec: 90 },
  ]

  const createOrders = (count: number, promisedMinSpread: [number, number]): SimOrder[] => {
    return Array.from({ length: count }, (_, i) => {
      const pLat = baseLat + (prng() - 0.5) * 0.05
      const pLon = baseLon + (prng() - 0.5) * 0.05
      const dLat = pLat + (prng() - 0.5) * 0.03
      const dLon = pLon + (prng() - 0.5) * 0.03
      const promised = Math.floor(promisedMinSpread[0] + prng() * (promisedMinSpread[1] - promisedMinSpread[0]))
      return {
        id: `ORD-${i + 1}`,
        referenceCode: `DQ-${4000 + i}`,
        pickupLat: pLat,
        pickupLon: pLon,
        dropoffLat: dLat,
        dropoffLon: dLon,
        requestedOffsetMin: 0,
        promisedOffsetMin: promised,
        estimatedDeliveryMin: 15 + Math.floor(prng() * 10),
      }
    })
  }

  return [
    {
      name: '1. Low Demand',
      description: 'Fewer orders than fleet capacity. Tests optimal low-load distribution.',
      drivers: cloneDrivers(standardDrivers),
      orders: createOrders(4, [60, 90]),
    },
    {
      name: '2. High Demand',
      description: 'More orders than available capacity (16 orders). Tests queue saturation and on-time degradation under sustained load.',
      drivers: cloneDrivers(standardDrivers),
      orders: createOrders(16, [60, 120]),
    },
    {
      name: '3. Limited Drivers',
      description: 'Only 2 drivers active for 8 orders. Tests queue saturation with a constrained fleet.',
      drivers: cloneDrivers(standardDrivers).map((d, i) => ({ ...d, isOnDuty: i < 2, isOnline: i < 2 })),
      orders: createOrders(8, [75, 120]),
    },
    {
      name: '4. Uneven Availability',
      description: 'Orders clustered around DRV-1. Tests nearest-driver hot-spotting vs workload sharing.',
      drivers: cloneDrivers(standardDrivers),
      orders: Array.from({ length: 8 }, (_, i) => ({
        id: `ORD-UNEVEN-${i + 1}`,
        referenceCode: `DQ-${5000 + i}`,
        pickupLat: baseLat + 0.01 + (prng() - 0.5) * 0.005,
        pickupLon: baseLon + 0.01 + (prng() - 0.5) * 0.005,
        dropoffLat: baseLat + 0.02,
        dropoffLon: baseLon + 0.02,
        requestedOffsetMin: 0,
        promisedOffsetMin: 80,
        estimatedDeliveryMin: 18,
      })),
    },
    {
      name: '5. Deadline Pressure',
      description: 'Tight deadlines (30-45 mins). Tests deadline safety gate and lateness prevention.',
      drivers: cloneDrivers(standardDrivers),
      orders: createOrders(10, [25, 45]),
    },
    {
      name: '6. Driver Offline',
      description: 'DRV-1 drops offline mid-execution. Tests resilience to unexpected unavailability.',
      drivers: cloneDrivers(standardDrivers),
      orders: createOrders(8, [70, 110]),
      perturbation: (step, drivers) => {
        if (step === 3) {
          const d1 = drivers.find((d) => d.id === 'DRV-1')
          if (d1) {
            d1.isOnline = false
            d1.isOnDuty = false
          }
        }
      },
    },
    {
      name: '7. Delayed Pickup',
      description: 'Orders have extended transit estimates simulating traffic bottlenecks.',
      drivers: cloneDrivers(standardDrivers),
      orders: createOrders(8, [60, 90]).map((o) => ({ ...o, estimatedDeliveryMin: o.estimatedDeliveryMin + 20 })),
    },
    {
      name: '8. Reassignment Conflict',
      description: 'Concurrent order surge competing for the best driver. Tests workload distribution under sustained demand.',
      drivers: cloneDrivers(standardDrivers),
      orders: createOrders(10, [45, 60]),
    },
  ]
}

export function runFullExperiment(): {
  results: PolicyResult[]
  aggregates: Record<string, { meanEta: number; onTimeRate: number; meanDelay: number; workloadStdDev: number; totalUnassigned: number; totalDistance: number }>
} {
  const scenarios = buildScenarios()
  const results: PolicyResult[] = []

  for (const scenario of scenarios) {
    results.push(solveNearest(scenario))
    results.push(solveWorkloadAware(scenario))
    results.push(solveDisruptionRecovery(scenario))
  }

  const policies = ['Nearest Eligible', 'Workload-Aware Guarded', 'Disruption Recovery']
  const aggregates: Record<string, { meanEta: number; onTimeRate: number; meanDelay: number; workloadStdDev: number; totalUnassigned: number; totalDistance: number }> = {}

  for (const pol of policies) {
    const subset = results.filter((r) => r.policyName === pol)
    aggregates[pol] = {
      meanEta: Number((subset.reduce((acc, r) => acc + r.meanPickupEtaMin, 0) / subset.length).toFixed(1)),
      onTimeRate: Number((subset.reduce((acc, r) => acc + r.onTimeRatePct, 0) / subset.length).toFixed(1)),
      meanDelay: Number((subset.reduce((acc, r) => acc + r.meanDeliveryDelayMin, 0) / subset.length).toFixed(1)),
      workloadStdDev: Number((subset.reduce((acc, r) => acc + r.workloadImbalanceStdDev, 0) / subset.length).toFixed(2)),
      totalUnassigned: subset.reduce((acc, r) => acc + r.unassignedOrders, 0),
      totalDistance: Number(subset.reduce((acc, r) => acc + r.totalDistanceKm, 0).toFixed(1)),
    }
  }

  return { results, aggregates }
}

// CLI Execution entrypoint
const isDirectExecution = /[\\/]experiment-runner\.(ts|js)$/.test(process.argv[1] ?? '')
if (isDirectExecution) {
  console.log('='.repeat(88))
  console.log('DispatchIQ — AI Real-Time Dispatch FYP Final Experiment Runner (Milestone 3)')
  console.log('Simulating Complete Delivery Lifecycle across 8 Scenarios and 3 Dispatch Policies')
  console.log('='.repeat(88))

  const { results, aggregates } = runFullExperiment()

  console.log('\n### AGGREGATE FULL-LIFECYCLE BENCHMARK SUMMARY\n')
  console.log('| Policy | Avg Pickup ETA (min) | On-Time Rate (%) | Mean Delay (min) | Workload Imbalance (StdDev) | Total Unassigned | Total Distance (km) |')
  console.log('|---|---|---|---|---|---|---|')
  for (const [name, stats] of Object.entries(aggregates)) {
    console.log(`| **${name}** | ${stats.meanEta} min | ${stats.onTimeRate}% | ${stats.meanDelay} min | ±${stats.workloadStdDev} | ${stats.totalUnassigned} | ${stats.totalDistance} km |`)
  }

  console.log('\n### SCENARIO-LEVEL LIFECYCLE BREAKDOWN\n')
  console.log('| Scenario | Policy | Delivered / Total | Pickup ETA | On-Time % | Mean Delay | Workload Imbalance | Violations |')
  console.log('|---|---|---|---|---|---|---|---|')
  for (const r of results) {
    console.log(`| ${r.scenarioName} | ${r.policyName} | ${r.deliveredOrders}/${r.assignedOrders + r.unassignedOrders} | ${r.meanPickupEtaMin} min | ${r.onTimeRatePct}% | ${r.meanDeliveryDelayMin} min | ±${r.workloadImbalanceStdDev} | ${r.constraintViolations} |`)
  }

  // Save deterministic JSON artifacts (latest + milestone-specific).
  try {
    const payload = JSON.stringify({ timestamp: new Date().toISOString(), milestone: 3, aggregates, results }, null, 2)
    const outputDirectory = new URL('../../docs/experiments/', import.meta.url)
    mkdirSync(outputDirectory, { recursive: true })

    // Overwrite the rolling "latest" artifact
    const latestPath = fileURLToPath(new URL('latest_benchmark.json', outputDirectory))
    writeFileSync(latestPath, payload)
    console.log(`\n✅ Saved latest benchmark artifact to: ${latestPath}`)

    // Save a milestone-3-specific immutable artifact
    const milestone3Path = fileURLToPath(new URL('milestone3_final_benchmark.json', outputDirectory))
    writeFileSync(milestone3Path, payload)
    console.log(`✅ Saved final benchmark artifact to: ${milestone3Path}\n`)
  } catch (err) {
    console.error('Could not save experiment artifact:', err)
  }
}
