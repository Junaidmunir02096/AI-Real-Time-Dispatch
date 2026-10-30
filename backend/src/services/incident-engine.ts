export type IncidentType =
  | 'stale_gps'
  | 'driver_offline'
  | 'deadline_risk'
  | 'assignment_rejected'
  | 'excessive_workload'
  | 'repeated_failures'
  | 'routing_unavailable'
  | 'assignment_conflict'

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical'
export type RecoveryAction = 'wait_monitor' | 'contact_driver' | 'reassign_unpicked' | 'prioritize_urgent' | 'recalculate_route' | 'escalate_dispatcher'

export interface IncidentDriverSnapshot {
  activeOrderIds: readonly string[]
  capacity: number
  driverId: string
  driverName: string
  isOnDuty: boolean
  locationReceivedAt: Date | null
  status: 'available' | 'on_trip' | 'offline'
}

export interface IncidentOrderSnapshot {
  assignedDriverId: string | null
  deadlineAt: Date | null
  estimatedDeliveryMinutes: number
  failureCount24h: number
  isPickedUp: boolean
  orderId: string
  referenceCode: string
  status: 'assigned' | 'in_transit' | 'failed' | 'cancelled' | 'delivered'
}

export interface IncidentDetectionInput {
  assignmentRejectedOrderIds?: readonly string[]
  drivers: readonly IncidentDriverSnapshot[]
  now: Date
  orders: readonly IncidentOrderSnapshot[]
  routingAvailable?: boolean
  staleAfterMinutes?: number
}

export interface DetectedIncident {
  driverId: string | null
  explanation: string
  fingerprint: string
  impactEstimate: string | null
  orderId: string | null
  recommendations: readonly { action: RecoveryAction; estimatedImpact: string | null; reason: string }[]
  severity: IncidentSeverity
  title: string
  type: IncidentType
}

const severityRank: Record<IncidentSeverity, number> = { low: 1, medium: 2, high: 3, critical: 4 }
const maxSeverity = (current: IncidentSeverity, candidate: IncidentSeverity) => severityRank[candidate] > severityRank[current] ? candidate : current

function recommendation(action: RecoveryAction, reason: string, estimatedImpact: string | null = null) {
  return { action, reason, estimatedImpact }
}

export function detectDispatchIncidents(input: IncidentDetectionInput): readonly DetectedIncident[] {
  const staleAfterMs = (input.staleAfterMinutes ?? 10) * 60_000
  const ordersByDriver = new Map<string, IncidentOrderSnapshot[]>()
  for (const order of input.orders) {
    if (order.assignedDriverId) ordersByDriver.set(order.assignedDriverId, [...(ordersByDriver.get(order.assignedDriverId) ?? []), order])
  }
  const incidents: DetectedIncident[] = []
  for (const driver of input.drivers) {
    const orders = ordersByDriver.get(driver.driverId) ?? []
    const activeOrders = orders.filter((order) => order.status === 'assigned' || order.status === 'in_transit')
    if (driver.isOnDuty && (!driver.locationReceivedAt || input.now.getTime() - driver.locationReceivedAt.getTime() > staleAfterMs)) {
      const severity: IncidentSeverity = activeOrders.length > 0 ? 'high' : 'medium'
      incidents.push({
        driverId: driver.driverId, explanation: driver.locationReceivedAt ? `No location update has been received for more than ${input.staleAfterMinutes ?? 10} minutes.` : 'The driver is on duty but has no recorded location.',
        fingerprint: `stale_gps:${driver.driverId}`, impactEstimate: activeOrders.length ? `${activeOrders.length} assigned order(s) may lose reliable ETA monitoring.` : null,
        orderId: activeOrders[0]?.orderId ?? null, recommendations: [recommendation('contact_driver', 'Confirm driver connectivity and safety before changing assignment state.'), recommendation('wait_monitor', 'Keep the assignment unchanged while the freshness window is monitored.')],
        severity, title: `GPS location is stale for ${driver.driverName}`, type: 'stale_gps',
      })
    }
    if (!driver.isOnDuty || driver.status === 'offline') {
      if (activeOrders.length > 0) incidents.push({
        driverId: driver.driverId, explanation: 'The driver is offline or off duty while active deliveries remain assigned.', fingerprint: `driver_offline:${driver.driverId}`,
        impactEstimate: `${activeOrders.length} active order(s) require dispatcher review.`, orderId: activeOrders[0]?.orderId ?? null,
        recommendations: [recommendation('contact_driver', 'Attempt contact and confirm whether the driver can continue.'), ...(activeOrders.some((order) => !order.isPickedUp) ? [recommendation('reassign_unpicked', 'Only unpicked orders may be considered for reassignment after eligibility is revalidated.', 'May reduce delay for unpicked orders.')] : []), recommendation('escalate_dispatcher', 'Escalate when contact fails or picked-up parcels are affected.')],
        severity: 'high', title: `Driver ${driver.driverName} is offline`, type: 'driver_offline',
      })
    }
    if (activeOrders.length >= driver.capacity) incidents.push({
      driverId: driver.driverId, explanation: `The driver has ${activeOrders.length} active order(s) against capacity ${driver.capacity}.`,
      fingerprint: `excessive_workload:${driver.driverId}`, impactEstimate: 'Additional assignments must be blocked until capacity is released.',
      orderId: activeOrders[0]?.orderId ?? null, recommendations: [recommendation('prioritize_urgent', 'Review urgent deadlines before accepting additional work.'), recommendation('recalculate_route', 'Recalculate the stop sequence with the current load.')],
      severity: activeOrders.length > driver.capacity ? 'critical' : 'high', title: `Workload limit reached for ${driver.driverName}`, type: 'excessive_workload',
    })
  }
  for (const order of input.orders) {
    if (order.status === 'assigned' || order.status === 'in_transit') {
      if (order.deadlineAt && input.now.getTime() + order.estimatedDeliveryMinutes * 60_000 > order.deadlineAt.getTime()) incidents.push({
        driverId: order.assignedDriverId, explanation: `The current delivery estimate exceeds the promised deadline for ${order.referenceCode}.`,
        fingerprint: `deadline_risk:${order.orderId}`, impactEstimate: 'On-time delivery is at risk based on the current deterministic estimate.',
        orderId: order.orderId, recommendations: [recommendation('prioritize_urgent', 'Place this delivery ahead of lower-priority stops where precedence and capacity allow.'), recommendation('recalculate_route', 'Generate a fresh route recommendation using current assignments.'), recommendation('escalate_dispatcher', 'Request dispatcher review when the deadline cannot be recovered safely.')],
        severity: 'high', title: `Deadline risk for ${order.referenceCode}`, type: 'deadline_risk',
      })
    }
    if (order.failureCount24h >= 2) incidents.push({
      driverId: order.assignedDriverId, explanation: `${order.referenceCode} has ${order.failureCount24h} recorded delivery failures in the last 24 hours.`,
      fingerprint: `repeated_failures:${order.orderId}`, impactEstimate: 'Further attempts may repeat the same exception without address or recipient intervention.',
      orderId: order.orderId, recommendations: [recommendation('contact_driver', 'Confirm the failure reason and required customer/address correction.'), recommendation('escalate_dispatcher', 'Escalate for controlled reschedule or customer support.')],
      severity: 'high', title: `Repeated delivery failures for ${order.referenceCode}`, type: 'repeated_failures',
    })
  }
  for (const orderId of input.assignmentRejectedOrderIds ?? []) incidents.push({
    driverId: null, explanation: 'An assignment was rejected and no replacement has been confirmed.', fingerprint: `assignment_rejected:${orderId}`, impactEstimate: 'The order may remain unassigned until a new eligible driver is approved.',
    orderId, recommendations: [recommendation('reassign_unpicked', 'Find and approve a new eligible driver only after current state is revalidated.'), recommendation('escalate_dispatcher', 'Escalate when no eligible replacement exists.')],
    severity: 'high', title: 'Assignment rejected', type: 'assignment_rejected',
  })
  if (input.routingAvailable === false) incidents.push({
    driverId: null, explanation: 'The route provider is unavailable; route estimates are not authoritative road travel times.', fingerprint: 'routing_unavailable:global',
    impactEstimate: 'Route recommendations may fall back to a geographic baseline or require manual planning.', orderId: null,
    recommendations: [recommendation('wait_monitor', 'Keep existing assignments and retry within provider limits.'), recommendation('escalate_dispatcher', 'Use manual review for urgent deliveries while the provider is unavailable.')],
    severity: 'medium', title: 'Routing service unavailable', type: 'routing_unavailable',
  })
  return incidents
}

export function compareIncidentSeverity(left: IncidentSeverity, right: IncidentSeverity) {
  return maxSeverity(left, right)
}
