import { analyticsSummary, driverUtilization, performanceTrends } from '../../data/mock-analytics-data'
import { dashboardDispatchRecommendation, fleetMapMarkers as dashboardFleetMarkers, recentDeliveries } from '../../data/mock-dashboard-data'
import { dispatchCenterInitialOrders, getDispatchRecommendation } from '../../data/mock-dispatch-center-data'
import { dashboardMetrics } from '../../data/mock-dispatch-data'
import { fleetDrivers, fleetMapMarkers } from '../../data/mock-fleet-data'
import { initialOperationsOrders } from '../../data/mock-orders-data'
import { initialWorkspaceSettings } from '../../data/mock-settings-data'
import type { AppNotification, Assignment, DispatchOrder, FleetDriver, NotificationType, OperationalIncident, OperationsOrder, RoutePlanRecommendation } from '../../types/dispatch'
import type { AppServices, AssignmentApprovalInput, CreateDriverInput, CreateOrderInput, UpdateDriverInput, UpdateOrderInput } from '../contracts'
import { ServiceError } from '../errors'

let mockOrderSequence = 3800
let mockDriverSequence = 100

const routeRecommendationFor = (driverId: string): RoutePlanRecommendation => {
  const driver = fleetDrivers.find((candidate) => candidate.id === driverId)
  const assigned = initialOperationsOrders.filter((order) => order.assignedDriverName === driver?.name && (order.status === 'assigned' || order.status === 'in_transit'))
  const proposed = [...assigned].sort((left, right) => (left.priority === 'urgent' ? -1 : right.priority === 'urgent' ? 1 : left.requestedAt.localeCompare(right.requestedAt)))
  const stops = proposed.flatMap((order, index) => {
    const pickup = order.status === 'in_transit' ? [] : [{ etaMinutes: index * 6 + 4, kind: 'pickup' as const, label: order.pickup.label, orderId: order.id, sequence: 0 }]
    return [...pickup, { etaMinutes: index * 6 + 10, kind: 'dropoff' as const, label: order.dropoff.label, orderId: order.id, sequence: 0 }]
  }).map((stop, index) => ({ ...stop, sequence: index + 1 }))
  return {
    baselineOrderIds: assigned.map((order) => order.id),
    computationTimeMs: 2,
    deadlineViolationCount: 0,
    driverId,
    proposedOrderIds: proposed.map((order) => order.id),
    routingSource: 'geographic-baseline-fallback',
    stops,
    totalDistanceKm: Number((proposed.length * 4.2).toFixed(2)),
    totalDurationMinutes: proposed.length * 12,
  }

}

let mockIncident: OperationalIncident = {
  id: 'incident-simulated-stale-gps',
  title: 'GPS location is stale for Usman Ali',
  type: 'stale_gps',
  severity: 'high',
  status: 'open',
  explanation: 'No location update has been received for more than 10 minutes.',
  impactEstimate: '2 assigned orders may lose reliable ETA monitoring.',
  driver: { id: 'drv-usman-ali', name: 'Usman Ali', referenceCode: 'DRV-004' },
  order: { id: 'DQ-3452', referenceCode: 'DQ-3452', status: 'in_transit' },
  detectedAt: '2026-10-30T10:00:00Z',
  recommendations: [
    { id: 'recovery-contact-driver', action: 'contact_driver', status: 'proposed', reason: 'Confirm driver connectivity and safety before changing assignment state.', estimatedImpact: null, requiresApproval: true },
    { id: 'recovery-monitor', action: 'wait_monitor', status: 'proposed', reason: 'Keep the assignment unchanged while the freshness window is monitored.', estimatedImpact: null, requiresApproval: true },
  ],
}

let mockNotifications: AppNotification[] = [{
  id: 'notification-demo-assignment',
  type: 'order_assigned',
  title: 'New order assigned',
  message: 'Order DQ-3452 has been assigned to your operations queue.',
  resourceType: 'order',
  resourceId: 'DQ-3452',
  readAt: null,
  createdAt: '2026-10-30T10:12:00Z',
}]

const locationFromLabel = (label: string) => ({ latitude: 0, longitude: 0, label })

const requireOperationsOrder = (orderId: string) => {
  const order = initialOperationsOrders.find((candidate) => candidate.id === orderId)
  if (!order) throw new ServiceError(`Order ${orderId} was not found in the mock service.`, { code: 'ORDER_NOT_FOUND', status: 404 })
  return order
}

const requireDriver = (driverId: string) => {
  const driver = fleetDrivers.find((candidate) => candidate.id === driverId)
  if (!driver) throw new ServiceError(`Driver ${driverId} was not found in the mock service.`, { code: 'DRIVER_NOT_FOUND', status: 404 })
  return driver
}

export const mockServices: AppServices = {
  dashboard: {
    async getOverview() {
      return { metrics: dashboardMetrics, fleetMarkers: dashboardFleetMarkers, dispatchRecommendation: dashboardDispatchRecommendation, recentDeliveries }
    },
  },
  drivers: {
    async create(input: CreateDriverInput): Promise<FleetDriver> {
      mockDriverSequence += 1
      return { id: `drv-mock-${mockDriverSequence}`, name: input.name, initials: input.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(), status: input.status, capacity: input.capacity, activeOrderCount: 0, deliveriesToday: 0, rating: 4.7, vehicleLabel: input.vehicleLabel, vehicleType: input.vehicleType, currentLocation: locationFromLabel('Dispatch HQ · simulated') }
    },
    async list() {
      return [...fleetDrivers]
    },
    async update(driverId: string, input: UpdateDriverInput) {
      return { ...requireDriver(driverId), ...input }
    },
  },
  orders: {
    async cancel(orderId: string) {
      return { ...requireOperationsOrder(orderId), status: 'cancelled' as const, updatedLabel: 'Cancelled by mock service' }
    },
    async create(input: CreateOrderInput): Promise<OperationsOrder> {
      mockOrderSequence += 1
      return { id: `DQ-${mockOrderSequence}`, customerName: input.customerName, priority: input.priority, status: 'unassigned', requestedLabel: 'Just now', updatedLabel: 'Created by mock service', requestedAt: '2026-10-29T09:00:00+05:00', estimatedDeliveryMinutes: 20, pickup: locationFromLabel(input.pickupLabel), dropoff: locationFromLabel(input.dropoffLabel) }
    },
    async getDispatchQueue(): Promise<readonly DispatchOrder[]> {
      return [...dispatchCenterInitialOrders]
    },
    async list() {
      return [...initialOperationsOrders]
    },
    async update(orderId: string, input: UpdateOrderInput) {
      const order = requireOperationsOrder(orderId)
      return { ...order, ...input, pickup: input.pickupLabel ? locationFromLabel(input.pickupLabel) : order.pickup, dropoff: input.dropoffLabel ? locationFromLabel(input.dropoffLabel) : order.dropoff, updatedLabel: 'Updated by mock service' }
    },
  },
  assignments: {
    async approve(input: AssignmentApprovalInput): Promise<Assignment> {
      return { id: `asg-${input.orderId.toLowerCase()}-${input.driverId}`, orderId: input.orderId, driverId: input.driverId, confidence: 0.96, pickupEtaMinutes: 7, status: 'approved', reasons: [] }
    },
    async getRecommendation(orderId: string) {
      return getDispatchRecommendation(orderId)
    },
  },
  routePlanning: {
    async approve(driverId: string, recommendation: RoutePlanRecommendation) {
      return { ...recommendation, driverId }
    },
    async getRecommendation(driverId: string) {
      return routeRecommendationFor(driverId)
    },
  },
  incidents: {
    async list() { return [mockIncident] },
    async scan() { return [mockIncident] },
    async decide(_incidentId: string, recommendationId: string, decision: 'approve' | 'reject') {
      mockIncident = { ...mockIncident, status: decision === 'approve' ? 'acknowledged' : mockIncident.status, recommendations: mockIncident.recommendations.map((recommendation) => recommendation.id === recommendationId ? { ...recommendation, status: decision === 'approve' ? 'approved' : 'rejected' } : recommendation) }
      return mockIncident
    },
  },
  notifications: {
    async list() { return { notifications: mockNotifications, unreadCount: mockNotifications.filter((notification) => !notification.readAt).length } },
    async markRead(notificationId: string) { mockNotifications = mockNotifications.map((notification) => notification.id === notificationId ? { ...notification, readAt: new Date().toISOString() } : notification); return { notifications: mockNotifications, unreadCount: mockNotifications.filter((notification) => !notification.readAt).length } },
    async getPreferences() { return ['order_assigned', 'assignment_accepted', 'assignment_rejected', 'delivery_delay', 'driver_offline', 'delivery_completed', 'incident_escalated'].map((type) => ({ type: type as NotificationType, enabled: true })) },
    async savePreference(type: NotificationType, enabled: boolean) { return [{ type, enabled }] },
  },
  tracking: {
    async getFleetSnapshot() {
      return { drivers: fleetDrivers, markers: fleetMapMarkers }
    },
  },
  analytics: {
    async getReport(range) {
      return { range, summary: analyticsSummary[range], performance: performanceTrends[range], driverUtilization }
    },
  },
  settings: {
    async get() {
      return initialWorkspaceSettings
    },
    async saveCompany(input) {
      return input
    },
    async saveDispatch(input) {
      return input
    },
    async saveNotifications(input) {
      return input
    },
  },
}
