import { analyticsSummary, driverUtilization, performanceTrends } from '../../data/mock-analytics-data'
import { dashboardDispatchRecommendation, fleetMapMarkers as dashboardFleetMarkers, recentDeliveries } from '../../data/mock-dashboard-data'
import { dispatchCenterInitialOrders, getDispatchRecommendation } from '../../data/mock-dispatch-center-data'
import { fleetDrivers, fleetMapMarkers } from '../../data/mock-fleet-data'
import { initialOperationsOrders } from '../../data/mock-orders-data'
import { initialWorkspaceSettings } from '../../data/mock-settings-data'
import type { AppNotification, Assignment, AutomationCenter, AutomationMode, AutomationWorkflow, CopilotAnswer, DashboardMetric, DelayRiskPrediction, DispatchOrder, FleetDriver, ImportHistoryItem, ImportPreview, NotificationType, OperationalIncident, OperationalReport, OperationsOrder, RoutePlanRecommendation } from '../../types/dispatch'
import type { AppServices, AssignmentApprovalInput, CreateDriverInput, CreateOrderInput, UpdateDriverInput, UpdateOrderInput } from '../contracts'
import { ServiceError } from '../errors'

let mockOrderSequence = 3800
let mockDriverSequence = 100
let mockOrders: OperationsOrder[] = [...initialOperationsOrders]

const routeRecommendationFor = (driverId: string): RoutePlanRecommendation => {
  const driver = fleetDrivers.find((candidate) => candidate.id === driverId)
  const assigned = mockOrders.filter((order) => order.assignedDriverName === driver?.name && (order.status === 'assigned' || order.status === 'in_transit'))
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
  const order = mockOrders.find((candidate) => candidate.id === orderId)
  if (!order) throw new ServiceError(`Order ${orderId} was not found in the mock service.`, { code: 'ORDER_NOT_FOUND', status: 404 })
  return order
}

const requireDriver = (driverId: string) => {
  const driver = fleetDrivers.find((candidate) => candidate.id === driverId)
  if (!driver) throw new ServiceError(`Driver ${driverId} was not found in the mock service.`, { code: 'DRIVER_NOT_FOUND', status: 404 })
  return driver
}

export const mockServices: AppServices = {
  copilot: {
    async query(question: string): Promise<CopilotAnswer> {
      return {
        answer: `Simulated read-only answer for “${question}”: the demo data contains one active delivery risk and one open operational incident. Connect the backend Copilot provider to ask questions against authorized PostgreSQL data.`,
        intent: 'summary',
        generatedAt: new Date().toISOString(),
        method: 'simulated-read-only-demo',
        references: [{ type: 'order', id: 'DQ-3452', label: 'DQ-3452', path: '/orders?reference=DQ-3452' }, { type: 'incident', id: 'incident-simulated-stale-gps', label: 'GPS location is stale', path: '/incidents?incident=incident-simulated-stale-gps' }],
        usage: { inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0, latencyMs: 1 },
      }
    },
  },
  delayRisks: {
    async list(): Promise<readonly DelayRiskPrediction[]> {
      return [{
        id: 'delay-risk-demo-1',
        orderId: 'DQ-3452',
        referenceCode: 'DQ-3452',
        orderStatus: 'in_transit',
        riskLevel: 'medium',
        method: 'rule-based-deadline-v1',
        modelVersion: 'rule-based-deadline-v1',
        predictionAt: '2026-10-30T10:15:00Z',
        deadlineAt: '2026-10-30T11:00:00Z',
        forecastDeliveryAt: '2026-10-30T10:42:00Z',
        explanation: 'Only 18 minutes of deadline buffer remain after the current delivery estimate.',
        suggestedAction: 'Monitor the delivery closely and review the route or driver status.',
        acknowledgedAt: null,
      }]
    },
    async scan(_csrfToken: string) { return this.list() },
    async acknowledge(predictionId: string, _csrfToken: string) {
      const predictions = await this.list()
      return predictions.map((prediction) => prediction.id === predictionId ? { ...prediction, acknowledgedAt: new Date().toISOString() } : prediction)
    },
  },
  automations: {
    async getCenter(): Promise<AutomationCenter> {
      return {
        policies: [
          ...(['automation-dispatch', 'automation-assignment', 'automation-delay', 'automation-offline', 'automation-recovery', 'automation-summary'].map((id, index) => ({ id, workflow: ['new_order_dispatch_recommendation', 'safe_automatic_order_assignment', 'delay_risk_monitoring', 'offline_driver_detection', 'recovery_recommendation', 'daily_operational_summary'][index] as AutomationWorkflow, label: ['New-order dispatch recommendation', 'Safe automatic order assignment', 'Delay risk monitoring', 'Offline driver detection', 'Recovery recommendation', 'Daily operational summary'][index], mode: index === 1 || index === 5 ? 'disabled' as const : 'recommend' as const, isPaused: false, maxRetries: 3, maxPickupEtaMinutes: 45, maxActiveOrders: 3, locationFreshnessSeconds: 300, updatedAt: '2026-10-30T10:00:00Z' }))),
        ],
        runs: [{ id: 'run-demo-1', workflow: 'offline_driver_detection', label: 'Offline driver detection', eventKey: 'driver:demo-offline:2026-10-30', mode: 'recommend', status: 'succeeded', attempt: 1, maxRetries: 3, triggerReason: 'Driver heartbeat exceeded the configured freshness window.', result: { decision: 'recommendation_recorded', requiresApproval: true }, errorMessage: null, startedAt: '2026-10-30T09:59:58Z', completedAt: '2026-10-30T09:59:59Z', createdAt: '2026-10-30T09:59:58Z' }],
      }
    },
    async updatePolicy(workflow: AutomationWorkflow, mode: AutomationMode, maxRetries: number, maxPickupEtaMinutes: number, maxActiveOrders: number, locationFreshnessSeconds: number, _csrfToken: string) {
      const center = await this.getCenter()
      return center.policies.find((policy) => policy.workflow === workflow) ?? { id: `automation-${workflow}`, workflow, label: workflow, mode, isPaused: false, maxRetries, maxPickupEtaMinutes, maxActiveOrders, locationFreshnessSeconds, updatedAt: new Date().toISOString() }
    },
    async pause(workflow: AutomationWorkflow, _csrfToken: string) { const center = await this.getCenter(); return center.policies.find((policy) => policy.workflow === workflow) ?? center.policies[0] },
    async resume(workflow: AutomationWorkflow, _csrfToken: string) { const center = await this.getCenter(); return center.policies.find((policy) => policy.workflow === workflow) ?? center.policies[0] },
    async emergencyStop(_csrfToken: string) { return { pausedPolicies: 6 } },
  },
  dashboard: {
    async getMetrics() {
      const availableDrivers = fleetDrivers.filter((driver) => driver.status === 'available').length
      const activeDeliveries = mockOrders.filter((o) => o.status === 'in_transit' || o.status === 'assigned').length
      const completedDeliveries = mockOrders.filter((o) => o.status === 'delivered').length
      const pendingRequests = mockOrders.filter((o) => o.status === 'unassigned').length
      return {
        totalDrivers: fleetDrivers.length,
        availableDrivers,
        activeDeliveries,
        completedDeliveries,
        pendingRequests,
        onTime: {
          evaluatedDeliveries: completedDeliveries,
          onTimeDeliveries: completedDeliveries,
          rate: completedDeliveries > 0 ? 100 : null,
        },
      }
    },
    async getOverview() {
      const metrics = await this.getMetrics()
      const busyDrivers = Math.max(0, metrics.totalDrivers - metrics.availableDrivers)
      const dynamicMetrics: DashboardMetric[] = [
        {
          id: 'activeDeliveries',
          label: 'Active Deliveries',
          value: String(metrics.activeDeliveries),
          trend: `${metrics.pendingRequests} pending requests`,
          trendDirection: 'neutral',
        },
        {
          id: 'onlineDrivers',
          label: 'Online Drivers',
          value: `${metrics.availableDrivers}/${metrics.totalDrivers}`,
          trend: `${metrics.availableDrivers} available / ${busyDrivers} on trip`,
          trendDirection: 'neutral',
        },
        {
          id: 'averageEta',
          label: 'Completed Deliveries',
          value: String(metrics.completedDeliveries),
          trend: 'Simulation order records',
          trendDirection: 'neutral',
        },
        {
          id: 'onTimeRate',
          label: 'On-Time Rate',
          value: metrics.onTime.rate === null ? '—' : `${metrics.onTime.rate}%`,
          trend: metrics.onTime.rate === null ? 'No delivered orders yet' : `${metrics.onTime.evaluatedDeliveries} evaluated`,
          trendDirection: metrics.onTime.rate === null ? 'neutral' : 'positive',
        },
      ]

      return {
        metrics: dynamicMetrics,
        fleetMarkers: dashboardFleetMarkers,
        dispatchRecommendation: dashboardDispatchRecommendation,
        recentDeliveries,
      }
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
      const order = requireOperationsOrder(orderId)
      const cancelled: OperationsOrder = {
        ...order,
        status: 'cancelled',
        updatedLabel: 'Cancelled by mock service',
      }
      mockOrders = mockOrders.map((o) => (o.id === orderId ? cancelled : o))
      return cancelled
    },
    async create(input: CreateOrderInput): Promise<OperationsOrder> {
      mockOrderSequence += 1
      const newOrder: OperationsOrder = {
        id: `DQ-${mockOrderSequence}`,
        version: 1,
        customerName: input.customerName,
        priority: input.priority,
        status: 'unassigned',
        requestedLabel: 'Just now',
        updatedLabel: 'Created by mock service',
        requestedAt: new Date().toISOString(),
        estimatedDeliveryMinutes: 20,
        pickup: locationFromLabel(input.pickupLabel),
        dropoff: locationFromLabel(input.dropoffLabel),
      }
      mockOrders = [newOrder, ...mockOrders]
      return newOrder
    },
    async getDispatchQueue(): Promise<readonly DispatchOrder[]> {
      return [...dispatchCenterInitialOrders]
    },
    async list() {
      return [...mockOrders]
    },
    async update(orderId: string, input: UpdateOrderInput) {
      const order = requireOperationsOrder(orderId)
      const updated: OperationsOrder = {
        ...order,
        ...input,
        pickup: input.pickupLabel ? locationFromLabel(input.pickupLabel) : order.pickup,
        dropoff: input.dropoffLabel ? locationFromLabel(input.dropoffLabel) : order.dropoff,
        updatedLabel: 'Updated by mock service',
      }
      mockOrders = mockOrders.map((o) => (o.id === orderId ? updated : o))
      return updated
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
    async scan(_csrfToken: string) { return [mockIncident] },
    async decide(_incidentId: string, recommendationId: string, decision: 'approve' | 'reject', _csrfToken: string) {
      mockIncident = { ...mockIncident, status: decision === 'approve' ? 'acknowledged' : mockIncident.status, recommendations: mockIncident.recommendations.map((recommendation) => recommendation.id === recommendationId ? { ...recommendation, status: decision === 'approve' ? 'approved' : 'rejected' } : recommendation) }
      return mockIncident
    },
  },
  notifications: {
    async list() { return { notifications: mockNotifications, unreadCount: mockNotifications.filter((notification) => !notification.readAt).length } },
    async markRead(notificationId: string) { mockNotifications = mockNotifications.map((notification) => notification.id === notificationId ? { ...notification, readAt: new Date().toISOString() } : notification); return { notifications: mockNotifications, unreadCount: mockNotifications.filter((notification) => !notification.readAt).length } },
    async markAllRead() { mockNotifications = mockNotifications.map((notification) => notification.readAt ? notification : { ...notification, readAt: new Date().toISOString() }); return { notifications: mockNotifications, unreadCount: 0 } },
    async getPreferences() { return ['order_assigned', 'assignment_accepted', 'assignment_rejected', 'delivery_delay', 'driver_offline', 'delivery_completed', 'incident_escalated'].map((type) => ({ type: type as NotificationType, enabled: true })) },
    async savePreference(type: NotificationType, enabled: boolean) { return [{ type, enabled }] },
  },
  imports: {
    async preview(_csrfToken: string, _fileName: string, csv: string): Promise<ImportPreview> {
      const rows = csv.trim().split(/\r?\n/).slice(1).filter(Boolean)
      return { jobId: 'mock-import-job', fileSha256: 'mock-file-hash', totalRows: rows.length, validRows: rows.length, invalidRows: 0, duplicateRows: 0, errors: [], duplicates: [], preview: rows.slice(0, 100).map((row) => ({ referenceCode: row.split(',')[0] ?? '', customerName: row.split(',')[2] ?? '', duplicate: false })) }
    },
    async confirm(_csrfToken: string, _jobId: string, _csv: string, _csvSha256: string, _duplicatePolicy: 'skip' | 'abort') { return { jobId: 'mock-import-job', importedRows: 1, skippedRows: 0, rejectedRows: 0, totalRows: 1 } },
    async history(): Promise<readonly ImportHistoryItem[]> { return [] },
    async template() { return 'reference_code,external_reference,customer_name,pickup_label,dropoff_label,priority,estimated_delivery_minutes,promised_delivery_at\r\n' },
  },
  reports: {
    async getOperational(query = {}): Promise<OperationalReport> { return { window: { from: query.from ?? null, to: query.to ?? null, period: query.period ?? 'daily' }, summary: { totalOrders: 0, completedDeliveries: 0, failedDeliveries: 0, averageDeliveryDurationMinutes: null, onTimeDeliveryPercentage: null, onTimeEvaluatedDeliveries: 0, exceptionCount: 0 }, periodPerformance: [], driverPerformance: [], dispatchStatistics: { recommendations: 0, approvals: 0, rejections: 0, overrides: 0, assignments: 0, completedAssignments: 0, rejectedAssignments: 0, averagePickupEtaMinutes: null }, delayAndExceptions: { delayedDeliveries: 0, averageDelayMinutes: null, exceptionCount: 0, reasons: [] } } },
    async exportOperational() { return 'reference_code,customer_name,status\r\n' },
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
    async saveCompany(input, _csrfToken: string) {
      return input
    },
    async saveDispatch(input, _csrfToken: string) {
      return input
    },
    async saveNotifications(input, _csrfToken: string) {
      return input
    },
  },
}
