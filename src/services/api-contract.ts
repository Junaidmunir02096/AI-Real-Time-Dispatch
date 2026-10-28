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
  assignmentRecommendation: (orderId: string) => `/orders/${orderId}/recommendation`,
  assignments: '/assignments',
  dashboardOverview: '/dashboard/overview',
  driver: (driverId: string) => `/drivers/${driverId}`,
  drivers: '/drivers',
  fleetSnapshot: '/tracking/fleet',
  order: (orderId: string) => `/orders/${orderId}`,
  orderCancellation: (orderId: string) => `/orders/${orderId}/cancel`,
  orders: '/orders',
  pendingOrders: '/orders?status=unassigned',
  settings: '/settings',
  settingsCompany: '/settings/company',
  settingsDispatch: '/settings/dispatch',
  settingsNotifications: '/settings/notifications',
} as const
