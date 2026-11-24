export interface GuardedDispatchOrder {
  orderId: string
  referenceCode: string
  priority: 'normal' | 'high' | 'urgent'
  pickupLatitude: number | null
  pickupLongitude: number | null
  promisedDeliveryAt: Date | null
  estimatedDeliveryMinutes: number
}

export interface GuardedDispatchDriver {
  driverId: string
  name: string
  status: string
  isActive: boolean
  isOnDuty: boolean
  capacity: number
  activeOrderCount: number
  locationLatitude: number | null
  locationLongitude: number | null
  locationRecordedAt: Date | null
}

export interface GuardedDispatchRules {
  maxPickupEtaMinutes: number
  maxActiveOrders: number
  locationFreshnessSeconds: number
}

export const DISPATCH_POLICY_VERSIONS = {
  nearestEligible: 'nearest-eligible-v1',
  workloadAware: 'workload-aware-v1',
} as const

export type DispatchPolicyVersion = typeof DISPATCH_POLICY_VERSIONS[keyof typeof DISPATCH_POLICY_VERSIONS]

export interface DispatchCandidate {
  driverId: string
  driverName: string
  pickupEtaMinutes: number
  activeOrderCount: number
  capacity: number
  distanceKm: number
  locationAgeSeconds: number
  score: number
  reasons: readonly string[]
}

export interface DispatchIneligibleDriver {
  driverId: string
  driverName: string
  reasons: readonly string[]
}

export interface DispatchPolicyRanking {
  policyVersion: DispatchPolicyVersion
  policyLabel: string
  candidates: readonly DispatchCandidate[]
}

export interface DispatchEvaluation {
  eligible: boolean
  reason: string
  /** Workload-aware ranking retained for the approval command and existing callers. */
  candidates: readonly DispatchCandidate[]
  policies: {
    nearestEligible: DispatchPolicyRanking
    workloadAware: DispatchPolicyRanking
  }
  ineligibleDrivers: readonly DispatchIneligibleDriver[]
}

const POLICY_LABELS = {
  nearestEligible: 'Nearest Eligible',
  workloadAware: 'Workload-Aware',
} as const

function emptyPolicies(): DispatchEvaluation['policies'] {
  return {
    nearestEligible: {
      policyVersion: DISPATCH_POLICY_VERSIONS.nearestEligible,
      policyLabel: POLICY_LABELS.nearestEligible,
      candidates: [],
    },
    workloadAware: {
      policyVersion: DISPATCH_POLICY_VERSIONS.workloadAware,
      policyLabel: POLICY_LABELS.workloadAware,
      candidates: [],
    },
  }
}

function haversineKm(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) {
  const radians = (value: number) => value * Math.PI / 180
  const dLat = radians(to.latitude - from.latitude)
  const dLon = radians(to.longitude - from.longitude)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Evaluates one order against the hard eligibility gates, then ranks the same eligible set under
 * two deterministic policies. The baseline never receives a preference that bypasses a gate.
 */
export function evaluateGuardedDispatch(order: GuardedDispatchOrder, drivers: readonly GuardedDispatchDriver[], rules: GuardedDispatchRules, now: Date): DispatchEvaluation {
  const policies = emptyPolicies()
  if (order.pickupLatitude === null || order.pickupLongitude === null) {
    return { eligible: false, reason: 'Pickup coordinates are unavailable; automatic assignment is ambiguous.', candidates: [], policies, ineligibleDrivers: [] }
  }
  if (!order.promisedDeliveryAt) {
    return { eligible: false, reason: 'A promised deadline is unavailable; automatic assignment is ambiguous.', candidates: [], policies, ineligibleDrivers: [] }
  }

  const candidates: DispatchCandidate[] = []
  const ineligibleDrivers: DispatchIneligibleDriver[] = []

  for (const driver of drivers) {
    const reasons: string[] = []
    if (!driver.isActive) reasons.push('driver_inactive')
    if (!driver.isOnDuty) reasons.push('driver_off_duty')
    if (driver.status !== 'available') reasons.push('driver_unavailable')
    if (driver.activeOrderCount >= Math.min(driver.capacity, rules.maxActiveOrders)) reasons.push('capacity_or_workload_limit')

    const { locationLatitude, locationLongitude, locationRecordedAt } = driver
    if (locationLatitude === null || locationLongitude === null || locationRecordedAt === null) {
      ineligibleDrivers.push({ driverId: driver.driverId, driverName: driver.name, reasons: [...reasons, 'location_unavailable'] })
      continue
    }
    if ((now.getTime() - locationRecordedAt.getTime()) / 1000 > rules.locationFreshnessSeconds) {
      ineligibleDrivers.push({ driverId: driver.driverId, driverName: driver.name, reasons: [...reasons, 'location_stale'] })
      continue
    }
    if (reasons.length > 0) {
      ineligibleDrivers.push({ driverId: driver.driverId, driverName: driver.name, reasons })
      continue
    }

    const distanceKm = haversineKm({ latitude: locationLatitude, longitude: locationLongitude }, { latitude: order.pickupLatitude, longitude: order.pickupLongitude })
    const pickupEtaMinutes = Math.ceil(distanceKm / 30 * 60)
    if (pickupEtaMinutes > rules.maxPickupEtaMinutes) {
      ineligibleDrivers.push({ driverId: driver.driverId, driverName: driver.name, reasons: ['pickup_eta_exceeds_policy'] })
      continue
    }
    const forecast = new Date(now.getTime() + (pickupEtaMinutes + order.estimatedDeliveryMinutes) * 60_000)
    if (forecast.getTime() > order.promisedDeliveryAt.getTime()) {
      ineligibleDrivers.push({ driverId: driver.driverId, driverName: driver.name, reasons: ['deadline_forecast_exceeds_promise'] })
      continue
    }

    candidates.push({
      activeOrderCount: driver.activeOrderCount,
      capacity: driver.capacity,
      distanceKm: Number(distanceKm.toFixed(2)),
      driverId: driver.driverId,
      driverName: driver.name,
      locationAgeSeconds: Math.max(0, Math.floor((now.getTime() - locationRecordedAt.getTime()) / 1000)),
      pickupEtaMinutes,
      reasons: ['fresh_location', 'within_capacity', 'within_pickup_eta', 'deadline_safe'],
      score: pickupEtaMinutes + driver.activeOrderCount * 5,
    })
  }

  const nearestEligible = [...candidates].sort((left, right) => left.pickupEtaMinutes - right.pickupEtaMinutes || left.driverId.localeCompare(right.driverId))
  const workloadAware = [...candidates].sort((left, right) => left.score - right.score || left.pickupEtaMinutes - right.pickupEtaMinutes || left.driverId.localeCompare(right.driverId))

  return {
    eligible: workloadAware.length > 0,
    reason: workloadAware.length > 0 ? 'At least one driver satisfies all guarded assignment constraints.' : 'No driver satisfies all guarded assignment constraints; dispatcher review is required.',
    candidates: workloadAware,
    policies: {
      nearestEligible: {
        policyVersion: DISPATCH_POLICY_VERSIONS.nearestEligible,
        policyLabel: POLICY_LABELS.nearestEligible,
        candidates: nearestEligible,
      },
      workloadAware: {
        policyVersion: DISPATCH_POLICY_VERSIONS.workloadAware,
        policyLabel: POLICY_LABELS.workloadAware,
        candidates: workloadAware,
      },
    },
    ineligibleDrivers,
  }
}
