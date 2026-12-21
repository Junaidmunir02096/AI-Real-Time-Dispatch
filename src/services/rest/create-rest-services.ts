import { apiEndpoints, type ApiClient, type ApiRequest } from '../api-contract'
import { isRecord } from '../browser-api'
import { liveTrackingService } from '../live-tracking-service'
import type { AppServices, AssignmentApprovalInput, CreateDriverInput, CreateOrderInput, UpdateDriverInput, UpdateOrderInput } from '../contracts'
import type { AnalyticsRange, AnalyticsReport, AppNotification, Assignment, AutomationCenter, AutomationMode, AutomationPolicy, AutomationWorkflow, CompanySettings, CopilotAnswer, DashboardMetrics, DashboardOverview, DelayRiskPrediction, DispatchOrder, DispatchPreferences, DispatchRecommendation, FleetDriver, FleetSnapshot, ImportHistoryItem, ImportPreview, NotificationSettings, NotificationType, OperationalIncident, OperationalReport, OperationsOrder, RecentDelivery, RoutePlanRecommendation, WorkspaceSettings } from '../../types/dispatch'

const requestData = async <T>(client: ApiClient, request: ApiRequest) => (await client.request<T>(request)).body.data

const isOperationalReport = (value: unknown): value is OperationalReport => {
  if (!isRecord(value) || !isRecord(value.window) || !isRecord(value.summary) || !Array.isArray(value.periodPerformance) || !Array.isArray(value.driverPerformance) || !isRecord(value.dispatchStatistics) || !isRecord(value.delayAndExceptions)) return false
  const summary = value.summary
  const dispatchStatistics = value.dispatchStatistics
  const delayAndExceptions = value.delayAndExceptions
  const summaryNumbers = ['totalOrders', 'completedDeliveries', 'failedDeliveries', 'onTimeEvaluatedDeliveries', 'exceptionCount']
  const dispatchNumbers = ['recommendations', 'approvals', 'rejections', 'overrides', 'assignments', 'completedAssignments', 'rejectedAssignments']
  const delayNumbers = ['delayedDeliveries', 'exceptionCount']
  return typeof value.window.period === 'string'
    && (value.window.from === null || typeof value.window.from === 'string')
    && (value.window.to === null || typeof value.window.to === 'string')
    && summaryNumbers.every((key) => typeof summary[key] === 'number')
    && dispatchNumbers.every((key) => typeof dispatchStatistics[key] === 'number')
    && delayNumbers.every((key) => typeof delayAndExceptions[key] === 'number')
    && value.periodPerformance.every(isRecord)
    && value.driverPerformance.every(isRecord)
}

const parseOperationalReport = (value: unknown): OperationalReport => {
  if (!isOperationalReport(value)) throw new Error('Invalid operational report response.')
  return value
}

// This adapter maps AppServices contracts to authenticated REST endpoints.
// All methods match the AppServices interface exactly; no unsafe casts are needed.
export function createRestServices(client: ApiClient): AppServices {
  return {
    analytics: {
      getReport: (range: AnalyticsRange) => requestData<AnalyticsReport>(client, { method: 'GET', path: apiEndpoints.analytics(range) }),
    },
    copilot: {
      query: (question: string) => requestData<CopilotAnswer>(client, { method: 'POST', path: apiEndpoints.copilotQuery, body: { question } }),
    },
    automations: {
      getCenter: () => requestData<AutomationCenter>(client, { method: 'GET', path: apiEndpoints.automations }),
      updatePolicy: (workflow: AutomationWorkflow, mode: AutomationMode, maxRetries: number, maxPickupEtaMinutes: number, maxActiveOrders: number, locationFreshnessSeconds: number, csrfToken: string) => requestData<AutomationPolicy>(client, { method: 'PATCH', path: apiEndpoints.automationPolicy(workflow), headers: { 'X-CSRF-Token': csrfToken }, body: { mode, maxRetries, maxPickupEtaMinutes, maxActiveOrders, locationFreshnessSeconds } }),
      pause: (workflow: AutomationWorkflow, csrfToken: string) => requestData<AutomationPolicy>(client, { method: 'POST', path: apiEndpoints.automationPause(workflow), headers: { 'X-CSRF-Token': csrfToken } }),
      resume: (workflow: AutomationWorkflow, csrfToken: string) => requestData<AutomationPolicy>(client, { method: 'POST', path: apiEndpoints.automationResume(workflow), headers: { 'X-CSRF-Token': csrfToken } }),
      emergencyStop: (csrfToken: string) => requestData<{ pausedPolicies: number }>(client, { method: 'POST', path: apiEndpoints.automationEmergencyStop, headers: { 'X-CSRF-Token': csrfToken } }),
    },
    delayRisks: {
      list: () => requestData<readonly DelayRiskPrediction[]>(client, { method: 'GET', path: apiEndpoints.delayRisks }),
      scan: (csrfToken: string) => requestData<readonly DelayRiskPrediction[]>(client, { method: 'POST', path: apiEndpoints.delayRiskScan, headers: { 'X-CSRF-Token': csrfToken } }),
      acknowledge: (predictionId: string, csrfToken: string) => requestData<readonly DelayRiskPrediction[]>(client, { method: 'POST', path: apiEndpoints.delayRiskAcknowledge(predictionId), headers: { 'X-CSRF-Token': csrfToken } }),
    },
    assignments: {
      approve: (input: AssignmentApprovalInput) => requestData<Assignment>(client, { method: 'POST', path: apiEndpoints.assignmentApprove(input.orderId), body: input }),
      getRecommendation: (orderId: string) => requestData<DispatchRecommendation>(client, { method: 'POST', path: apiEndpoints.assignmentRecommendation(orderId) }),
    },
    dashboard: {
      getMetrics: () => requestData<DashboardMetrics>(client, { method: 'GET', path: apiEndpoints.dashboardOverview }),
      getOverview: async () => {
        const [metrics, fleetSnapshot, ordersData, pendingOrders] = await Promise.all([
          requestData<DashboardMetrics>(client, { method: 'GET', path: apiEndpoints.dashboardOverview }),
          liveTrackingService.getSnapshot().catch(() => null),
          requestData<readonly OperationsOrder[]>(client, { method: 'GET', path: `${apiEndpoints.orders}?page=1&pageSize=6` }).catch(() => []),
          requestData<readonly DispatchOrder[]>(client, { method: 'GET', path: `${apiEndpoints.pendingOrders}&page=1&pageSize=1` }).catch(() => []),
        ])

        const topPendingOrder = pendingOrders[0]
        let dispatchRecommendation: DashboardOverview['dispatchRecommendation']
        if (topPendingOrder) {
          const recResponse = await requestData<{
            policies?: {
              workloadAware?: {
                candidates?: readonly {
                  driverId: string
                  driverName: string
                  pickupEtaMinutes: number
                  activeOrderCount: number
                  score: number
                }[]
              }
            }
          }>(client, { method: 'POST', path: apiEndpoints.assignmentRecommendation(topPendingOrder.id) }).catch(() => null)
          const topCandidate = recResponse?.policies?.workloadAware?.candidates?.[0]
          if (topCandidate) {
            dispatchRecommendation = {
              assignmentId: `rec-${topPendingOrder.id}`,
              orderId: topPendingOrder.id,
              referenceCode: topPendingOrder.referenceCode,
              priority: topPendingOrder.priority,
              pickupLabel: topPendingOrder.pickup.label,
              dropoffLabel: topPendingOrder.dropoff.label,
              driverId: topCandidate.driverId,
              driverName: topCandidate.driverName,
              driverStatus: 'available',
              activeOrderCount: topCandidate.activeOrderCount,
              pickupEtaMinutes: topCandidate.pickupEtaMinutes,
              confidence: Math.max(0, Math.min(1, topCandidate.score / 100)),
            }
          }
        }

        const recentDeliveries: RecentDelivery[] = ordersData
          .filter((order) => order.status === 'in_transit' || order.status === 'delivered')
          .slice(0, 5)
          .map((order) => ({
            id: order.referenceCode ?? order.id,
            driverId: 'assigned',
            driverName: order.assignedDriverName ?? 'Assigned driver',
            driverStatus: (order.status === 'in_transit' ? 'on_trip' : 'available') as RecentDelivery['driverStatus'],
            zone: order.dropoff.label,
            etaMinutes: order.estimatedDeliveryMinutes,
            status: order.status as 'in_transit' | 'delivered',
          }))

        const busyDrivers = Math.max(0, metrics.totalDrivers - metrics.availableDrivers)

        return {
          metrics: [
            { id: 'activeDeliveries', label: 'Active Deliveries', value: String(metrics.activeDeliveries), trend: `${metrics.pendingRequests} pending requests`, trendDirection: 'neutral' as const },
            { id: 'onlineDrivers', label: 'Online Drivers', value: `${metrics.availableDrivers}/${metrics.totalDrivers}`, trend: `${metrics.availableDrivers} available / ${busyDrivers} on trip`, trendDirection: 'neutral' as const },
            { id: 'averageEta', label: 'Completed Deliveries', value: String(metrics.completedDeliveries), trend: 'Live database records', trendDirection: 'neutral' as const },
            { id: 'onTimeRate', label: 'On-Time Rate', value: metrics.onTime.rate === null ? '—' : `${metrics.onTime.rate}%`, trend: metrics.onTime.rate === null ? 'No delivered orders yet' : `${metrics.onTime.evaluatedDeliveries} evaluated`, trendDirection: metrics.onTime.rate === null ? ('neutral' as const) : ('positive' as const) },
          ],
          fleetMarkers: fleetSnapshot?.markers ?? [],
          dispatchRecommendation,
          recentDeliveries,
        }
      },
    },
    drivers: {
      create: (input: CreateDriverInput) => requestData<FleetDriver & { invitationToken?: string; invitationExpiresAt?: string }>(client, { method: 'POST', path: apiEndpoints.drivers, body: input }),
      list: () => requestData<readonly FleetDriver[]>(client, { method: 'GET', path: apiEndpoints.drivers }),
      update: (driverId: string, input: UpdateDriverInput) => requestData<FleetDriver>(client, { method: 'PATCH', path: apiEndpoints.driver(driverId), body: input }),
    },
    incidents: {
      list: () => requestData<readonly OperationalIncident[]>(client, { method: 'GET', path: apiEndpoints.incidents }),
      scan: (csrfToken: string) => requestData<readonly OperationalIncident[]>(client, { method: 'POST', path: apiEndpoints.incidentScan, headers: { 'X-CSRF-Token': csrfToken }, body: { routingAvailable: false } }),
      decide: (incidentId: string, recommendationId: string, decision: 'approve' | 'reject', csrfToken: string) => requestData<OperationalIncident>(client, { method: 'POST', path: apiEndpoints.incidentDecision(incidentId, recommendationId), headers: { 'X-CSRF-Token': csrfToken }, body: { decision } }),
    },
    imports: {
      preview: (csrfToken: string, fileName: string, csv: string) => requestData<ImportPreview>(client, { method: 'POST', path: apiEndpoints.importPreview, headers: { 'X-CSRF-Token': csrfToken }, body: { fileName, csv } }),
      confirm: (csrfToken: string, jobId: string, csv: string, csvSha256: string, duplicatePolicy: 'skip' | 'abort') => requestData<{ jobId: string; importedRows: number; skippedRows: number; rejectedRows: number; totalRows: number }>(client, { method: 'POST', path: apiEndpoints.importConfirm(jobId), headers: { 'X-CSRF-Token': csrfToken }, body: { csv, csvSha256, duplicatePolicy } }),
      history: () => requestData<readonly ImportHistoryItem[]>(client, { method: 'GET', path: apiEndpoints.importHistory }),
      template: () => requestData<string>(client, { method: 'GET', path: apiEndpoints.importTemplate }),
    },
    notifications: {
      list: (type?: NotificationType) => requestData<{ notifications: readonly AppNotification[]; unreadCount: number }>(client, { method: 'GET', path: `${apiEndpoints.notifications}${type ? `?type=${encodeURIComponent(type)}` : ''}` }),
      markRead: (notificationId: string) => requestData<{ notifications: readonly AppNotification[]; unreadCount: number }>(client, { method: 'POST', path: apiEndpoints.notificationRead(notificationId) }),
      markAllRead: () => requestData<{ notifications: readonly AppNotification[]; unreadCount: number }>(client, { method: 'POST', path: apiEndpoints.notificationsReadAll }),
      getPreferences: () => requestData<readonly { type: NotificationType; enabled: boolean }[]>(client, { method: 'GET', path: apiEndpoints.notificationPreferences }),
      savePreference: (type: NotificationType, enabled: boolean) => requestData<readonly { type: NotificationType; enabled: boolean }[]>(client, { method: 'PATCH', path: apiEndpoints.notificationPreferences, body: { type, enabled } }),
    },
    reports: {
      getOperational: async (query = {}) => { const search = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === 'string')); const suffix = search.size ? `?${search}` : ''; return parseOperationalReport(await requestData<OperationalReport>(client, { method: 'GET', path: apiEndpoints.operationalReport(suffix) })) },
      exportOperational: (query = {}) => { const search = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === 'string')); const suffix = search.size ? `?${search}` : ''; return requestData<string>(client, { method: 'GET', path: apiEndpoints.operationalReportExport(suffix) }) },
    },
    orders: {
      cancel: (orderId: string) => requestData<OperationsOrder>(client, { method: 'POST', path: apiEndpoints.orderCancellation(orderId) }),
      create: (input: CreateOrderInput) => requestData<OperationsOrder>(client, { method: 'POST', path: apiEndpoints.orders, body: input }),
      getDispatchQueue: () => requestData<readonly DispatchOrder[]>(client, { method: 'GET', path: apiEndpoints.pendingOrders }),
      list: () => requestData<readonly OperationsOrder[]>(client, { method: 'GET', path: apiEndpoints.orders }),
      update: (orderId: string, input: UpdateOrderInput) => requestData<OperationsOrder>(client, { method: 'PATCH', path: apiEndpoints.order(orderId), body: input }),
    },
    routePlanning: {
      approve: (driverId: string, recommendation: RoutePlanRecommendation) => {
        void driverId
        if (!recommendation.id || recommendation.version === undefined) throw new Error('A persisted route plan is required before approval.')
        return requestData<RoutePlanRecommendation>(client, { method: 'POST', path: apiEndpoints.routePlanApproval(recommendation.id), body: { version: recommendation.version } })
      },
      getRecommendation: (driverId: string) => requestData<RoutePlanRecommendation>(client, { method: 'POST', path: apiEndpoints.routePlanRecommendation(driverId) }),
    },
    settings: {
      get: () => requestData<WorkspaceSettings>(client, { method: 'GET', path: apiEndpoints.settings }),
      saveCompany: (input: CompanySettings, csrfToken: string) => requestData<CompanySettings>(client, { method: 'PUT', path: apiEndpoints.settingsCompany, headers: { 'X-CSRF-Token': csrfToken }, body: input }),
      saveDispatch: (input: DispatchPreferences, csrfToken: string) => requestData<DispatchPreferences>(client, { method: 'PUT', path: apiEndpoints.settingsDispatch, headers: { 'X-CSRF-Token': csrfToken }, body: input }),
      saveNotifications: (input: NotificationSettings, csrfToken: string) => requestData<NotificationSettings>(client, { method: 'PUT', path: apiEndpoints.settingsNotifications, headers: { 'X-CSRF-Token': csrfToken }, body: input }),
    },
    tracking: {
      getFleetSnapshot: () => requestData<FleetSnapshot>(client, { method: 'GET', path: apiEndpoints.fleetSnapshot }),
    },
  }
}
