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

export interface DispatchCandidate {
  driverId: string
  driverName: string
  pickupEtaMinutes: number
  score: number
  reasons: readonly string[]
}

export interface DispatchEvaluation {
  eligible: boolean
  reason: string
  candidates: readonly DispatchCandidate[]
}

function haversineKm(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }) {
  const radians = (value: number) => value * Math.PI / 180
  const dLat = radians(to.latitude - from.latitude)
  const dLon = radians(to.longitude - from.longitude)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function evaluateGuardedDispatch(order: GuardedDispatchOrder, drivers: readonly GuardedDispatchDriver[], rules: GuardedDispatchRules, now: Date): DispatchEvaluation {
  if (order.pickupLatitude === null || order.pickupLongitude === null) return { eligible: false, reason: 'Pickup coordinates are unavailable; automatic assignment is ambiguous.', candidates: [] }
  if (!order.promisedDeliveryAt) return { eligible: false, reason: 'A promised deadline is unavailable; automatic assignment is ambiguous.', candidates: [] }
  const candidates: DispatchCandidate[] = []
  for (const driver of drivers) {
    const reasons: string[] = []
    if (!driver.isActive) reasons.push('driver_inactive')
    if (!driver.isOnDuty) reasons.push('driver_off_duty')
    if (driver.status !== 'available') reasons.push('driver_unavailable')
    if (driver.locationLatitude === null || driver.locationLongitude === null || !driver.locationRecordedAt) reasons.push('location_unavailable')
    else if ((now.getTime() - driver.locationRecordedAt.getTime()) / 1000 > rules.locationFreshnessSeconds) reasons.push('location_stale')
    if (driver.activeOrderCount >= Math.min(driver.capacity, rules.maxActiveOrders)) reasons.push('capacity_or_workload_limit')
    if (reasons.length > 0) continue
    const distanceKm = haversineKm({ latitude: driver.locationLatitude as number, longitude: driver.locationLongitude as number }, { latitude: order.pickupLatitude, longitude: order.pickupLongitude })
    const pickupEtaMinutes = Math.ceil(distanceKm / 30 * 60)
    if (pickupEtaMinutes > rules.maxPickupEtaMinutes) continue
    const forecast = new Date(now.getTime() + (pickupEtaMinutes + order.estimatedDeliveryMinutes) * 60_000)
    if (forecast.getTime() > order.promisedDeliveryAt.getTime()) continue
    candidates.push({ driverId: driver.driverId, driverName: driver.name, pickupEtaMinutes, score: pickupEtaMinutes + driver.activeOrderCount * 5, reasons: ['fresh_location', 'within_capacity', 'within_pickup_eta', 'deadline_safe'] })
  }
  candidates.sort((left, right) => left.score - right.score || left.driverId.localeCompare(right.driverId))
  return candidates.length > 0 ? { eligible: true, reason: 'At least one driver satisfies all guarded assignment constraints.', candidates } : { eligible: false, reason: 'No driver satisfies all guarded assignment constraints; dispatcher review is required.', candidates: [] }
}
