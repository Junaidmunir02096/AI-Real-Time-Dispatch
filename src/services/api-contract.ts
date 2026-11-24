import type { ApiErrorLike } from './errors'

export interface ApiEnvelope<T> {
  data: T
  meta?: ApiPageMeta
}

export interface ApiPageMeta {
  page: number
  pageSize: number
  total: number
}

export interface ApiRequest {
  body?: unknown
  headers?: Readonly<Record<string, string>>
  method: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT'
  path: string
}

export interface ApiResponse<T> {
  body: ApiEnvelope<T>
  status: number
}

export interface ApiClient {
  request<T>(request: ApiRequest): Promise<ApiResponse<T>>
}

export type ApiFailure = ApiErrorLike

export const apiEndpoints = {
  analytics: (range: string) => `/analytics/dispatch?range=${encodeURIComponent(range)}`,
  assignmentRecommendation: (orderId: string) => `/dispatch/orders/${orderId}/recommendation`,
  assignmentApprove: (orderId: string) => `/dispatch/orders/${orderId}/approve`,
  assignments: '/dispatch',
  dashboardOverview: '/dashboard/overview',
  driver: (driverId: string) => `/drivers/${driverId}`,
  drivers: '/drivers',
  fleetSnapshot: '/tracking/fleet',
  order: (orderId: string) => `/orders/${orderId}`,
  orderCancellation: (orderId: string) => `/orders/${orderId}/cancel`,
  orders: '/orders',
  pendingOrders: '/orders?status=unassigned',
  routePlanApproval: (routePlanId: string) => `/routes/plans/${routePlanId}/approve`,
  routePlanRecommendation: (driverId: string) => `/routes/drivers/${driverId}/recommendation`,
  incidents: '/incidents',
  incidentScan: '/incidents/scan',
  incidentDecision: (incidentId: string, recommendationId: string) => `/incidents/${incidentId}/recommendations/${recommendationId}/decision`,
  notifications: '/notifications',
  notificationsReadAll: '/notifications/read-all',
  notificationPreferences: '/notifications/preferences',
  notificationRead: (notificationId: string) => `/notifications/${notificationId}/read`,
  importPreview: '/order-imports/preview',
  importHistory: '/order-imports/history',
  importTemplate: '/order-imports/template',
  importConfirm: (jobId: string) => `/order-imports/${jobId}/confirm`,
  operationalReport: (query = '') => `/reports/operational${query}`,
  operationalReportExport: (query = '') => `/reports/operational/export${query}`,
  automations: '/automations',
  automationPolicy: (workflow: string) => `/automations/${workflow}`,
  automationPause: (workflow: string) => `/automations/${workflow}/pause`,
  automationResume: (workflow: string) => `/automations/${workflow}/resume`,
  automationEmergencyStop: '/automations/emergency-stop',
  delayRisks: '/delay-risks',
  delayRiskScan: '/delay-risks/scan',
  delayRiskAcknowledge: (predictionId: string) => `/delay-risks/${predictionId}/acknowledge`,
  copilotQuery: '/copilot/query',
  settings: '/settings',
  settingsCompany: '/settings/company',
  settingsDispatch: '/settings/dispatch',
  settingsNotifications: '/settings/notifications',
} as const
