import { apiEndpoints, type ApiClient, type ApiRequest } from '../api-contract'
import type { AppServices, AssignmentApprovalInput, CreateDriverInput, CreateOrderInput, UpdateDriverInput, UpdateOrderInput } from '../contracts'
import type { AnalyticsRange, AnalyticsReport, AppNotification, Assignment, CompanySettings, DashboardOverview, DispatchOrder, DispatchPreferences, DispatchRecommendation, FleetDriver, FleetSnapshot, NotificationSettings, NotificationType, OperationalIncident, OperationsOrder, RoutePlanRecommendation, WorkspaceSettings } from '../../types/dispatch'

const requestData = async <T>(client: ApiClient, request: ApiRequest) => (await client.request<T>(request)).body.data

// This adapter contains endpoint and payload mappings only. A future Node.js integration
// supplies an ApiClient implementation (for example, fetch with authentication and retries).
export function createRestServices(client: ApiClient): AppServices {
  return {
    analytics: {
      getReport: (range: AnalyticsRange) => requestData<AnalyticsReport>(client, { method: 'GET', path: apiEndpoints.analytics(range) }),
    },
    assignments: {
      approve: (input: AssignmentApprovalInput) => requestData<Assignment>(client, { method: 'POST', path: apiEndpoints.assignments, body: input }),
      getRecommendation: (orderId: string) => requestData<DispatchRecommendation>(client, { method: 'GET', path: apiEndpoints.assignmentRecommendation(orderId) }),
    },
    dashboard: {
      getOverview: () => requestData<DashboardOverview>(client, { method: 'GET', path: apiEndpoints.dashboardOverview }),
    },
    drivers: {
      create: (input: CreateDriverInput) => requestData<FleetDriver>(client, { method: 'POST', path: apiEndpoints.drivers, body: input }),
      list: () => requestData<readonly FleetDriver[]>(client, { method: 'GET', path: apiEndpoints.drivers }),
      update: (driverId: string, input: UpdateDriverInput) => requestData<FleetDriver>(client, { method: 'PATCH', path: apiEndpoints.driver(driverId), body: input }),
    },
    incidents: {
      list: () => requestData<readonly OperationalIncident[]>(client, { method: 'GET', path: apiEndpoints.incidents }),
      scan: () => requestData<readonly OperationalIncident[]>(client, { method: 'POST', path: apiEndpoints.incidentScan }),
      decide: (incidentId: string, recommendationId: string, decision: 'approve' | 'reject') => requestData<OperationalIncident>(client, { method: 'POST', path: apiEndpoints.incidentDecision(incidentId, recommendationId), body: { decision } }),
    },
    notifications: {
      list: (type?: NotificationType) => requestData<{ notifications: readonly AppNotification[]; unreadCount: number }>(client, { method: 'GET', path: `${apiEndpoints.notifications}${type ? `?type=${encodeURIComponent(type)}` : ''}` }),
      markRead: (notificationId: string) => requestData<{ notifications: readonly AppNotification[]; unreadCount: number }>(client, { method: 'POST', path: apiEndpoints.notificationRead(notificationId) }),
      getPreferences: () => requestData<readonly { type: NotificationType; enabled: boolean }[]>(client, { method: 'GET', path: apiEndpoints.notificationPreferences }),
      savePreference: (type: NotificationType, enabled: boolean) => requestData<readonly { type: NotificationType; enabled: boolean }[]>(client, { method: 'PATCH', path: apiEndpoints.notificationPreferences, body: { type, enabled } }),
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
      saveCompany: (input: CompanySettings) => requestData<CompanySettings>(client, { method: 'PUT', path: apiEndpoints.settingsCompany, body: input }),
      saveDispatch: (input: DispatchPreferences) => requestData<DispatchPreferences>(client, { method: 'PUT', path: apiEndpoints.settingsDispatch, body: input }),
      saveNotifications: (input: NotificationSettings) => requestData<NotificationSettings>(client, { method: 'PUT', path: apiEndpoints.settingsNotifications, body: input }),
    },
    tracking: {
      getFleetSnapshot: () => requestData<FleetSnapshot>(client, { method: 'GET', path: apiEndpoints.fleetSnapshot }),
    },
  }
}
