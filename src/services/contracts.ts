import type { AnalyticsRange, AnalyticsReport, AppNotification, Assignment, AutomationCenter, AutomationMode, AutomationWorkflow, CompanySettings, CopilotAnswer, DashboardMetrics, DashboardOverview, DelayRiskPrediction, DispatchOrder, DispatchPreferences, DispatchRecommendation, FleetDriver, FleetSnapshot, ImportHistoryItem, ImportPreview, NotificationSettings, NotificationType, OperationalIncident, OperationalReport, OperationsOrder, OrderPriority, RoutePlanRecommendation, WorkspaceSettings } from '../types/dispatch'

export interface CreateDriverInput {
  capacity: number
  email: string
  name: string
  status: FleetDriver['status']
  vehicleLabel: string
  vehicleType: string
}

export type UpdateDriverInput = Partial<CreateDriverInput>

export interface CreateOrderInput {
  customerName: string
  dropoffLabel: string
  pickupLabel: string
  priority: OrderPriority
  /** Coordinates captured when the user selects a suggestion from location autocomplete */
  dropoffLatitude?: number
  dropoffLongitude?: number
  pickupLatitude?: number
  pickupLongitude?: number
}

export type UpdateOrderInput = Partial<CreateOrderInput>

export interface AssignmentApprovalInput {
  driverId: string
  orderId: string
  recommendationId: string
}

export interface DriverService {
  create(input: CreateDriverInput): Promise<FleetDriver & { invitationToken?: string; invitationExpiresAt?: string }>
  list(): Promise<readonly FleetDriver[]>
  update(driverId: string, input: UpdateDriverInput): Promise<FleetDriver>
}

export interface OrderService {
  cancel(orderId: string): Promise<OperationsOrder>
  create(input: CreateOrderInput): Promise<OperationsOrder>
  getDispatchQueue(): Promise<readonly DispatchOrder[]>
  list(): Promise<readonly OperationsOrder[]>
  update(orderId: string, input: UpdateOrderInput): Promise<OperationsOrder>
}

export interface AssignmentService {
  approve(input: AssignmentApprovalInput): Promise<Assignment>
  getRecommendation(orderId: string): Promise<DispatchRecommendation>
}

export interface RoutePlanningService {
  approve(driverId: string, recommendation: RoutePlanRecommendation): Promise<RoutePlanRecommendation>
  getRecommendation(driverId: string): Promise<RoutePlanRecommendation>
}

export interface IncidentService {
  decide(incidentId: string, recommendationId: string, decision: 'approve' | 'reject', csrfToken: string): Promise<OperationalIncident>
  list(): Promise<readonly OperationalIncident[]>
  scan(csrfToken: string): Promise<readonly OperationalIncident[]>
}

export interface NotificationService {
  list(type?: NotificationType): Promise<{ notifications: readonly AppNotification[]; unreadCount: number }>
  markRead(notificationId: string): Promise<{ notifications: readonly AppNotification[]; unreadCount: number }>
  markAllRead(): Promise<{ notifications: readonly AppNotification[]; unreadCount: number }>
  getPreferences(): Promise<readonly { type: NotificationType; enabled: boolean }[]>
  savePreference(type: NotificationType, enabled: boolean): Promise<readonly { type: NotificationType; enabled: boolean }[]>
}

export interface ImportService {
  preview(csrfToken: string, fileName: string, csv: string): Promise<ImportPreview>
  confirm(csrfToken: string, jobId: string, csv: string, csvSha256: string, duplicatePolicy: 'skip' | 'abort'): Promise<{ jobId: string; importedRows: number; skippedRows: number; rejectedRows: number; totalRows: number }>
  history(): Promise<readonly ImportHistoryItem[]>
  template(): Promise<string>
}

export interface ReportService {
  getOperational(query?: { from?: string; to?: string; period?: 'daily' | 'weekly' }): Promise<OperationalReport>
  exportOperational(query?: { from?: string; to?: string; period?: 'daily' | 'weekly' }): Promise<string>
}

export interface AutomationService {
  getCenter(): Promise<AutomationCenter>
  updatePolicy(workflow: AutomationWorkflow, mode: AutomationMode, maxRetries: number, maxPickupEtaMinutes: number, maxActiveOrders: number, locationFreshnessSeconds: number, csrfToken: string): Promise<AutomationCenter['policies'][number]>
  pause(workflow: AutomationWorkflow, csrfToken: string): Promise<AutomationCenter['policies'][number]>
  resume(workflow: AutomationWorkflow, csrfToken: string): Promise<AutomationCenter['policies'][number]>
  emergencyStop(csrfToken: string): Promise<{ pausedPolicies: number }>
}

export interface DelayRiskService {
  list(): Promise<readonly DelayRiskPrediction[]>
  scan(csrfToken: string): Promise<readonly DelayRiskPrediction[]>
  acknowledge(predictionId: string, csrfToken: string): Promise<readonly DelayRiskPrediction[]>
}

export interface CopilotService {
  query(question: string): Promise<CopilotAnswer>
}

export interface TrackingService {
  getFleetSnapshot(): Promise<FleetSnapshot>
}

export interface AnalyticsService {
  getReport(range: AnalyticsRange): Promise<AnalyticsReport>
}

export interface DashboardService {
  getMetrics(): Promise<DashboardMetrics>
  getOverview(): Promise<DashboardOverview>
}

export interface SettingsService {
  get(): Promise<WorkspaceSettings>
  saveCompany(input: CompanySettings, csrfToken: string): Promise<CompanySettings>
  saveDispatch(input: DispatchPreferences, csrfToken: string): Promise<DispatchPreferences>
  saveNotifications(input: NotificationSettings, csrfToken: string): Promise<NotificationSettings>
}

export interface AppServices {
  analytics: AnalyticsService
  copilot: CopilotService
  automations: AutomationService
  delayRisks: DelayRiskService
  assignments: AssignmentService
  dashboard: DashboardService
  drivers: DriverService
  incidents: IncidentService
  imports: ImportService
  notifications: NotificationService
  reports: ReportService
  orders: OrderService
  routePlanning: RoutePlanningService
  settings: SettingsService
  tracking: TrackingService
}

export interface DispatchSocketEventMap {
  'analytics:report.updated': AnalyticsReport
  'driver:status.updated': Pick<FleetDriver, 'id' | 'status' | 'activeOrderCount'>
  'fleet:snapshot.updated': FleetSnapshot
  'order:updated': OperationsOrder
  'tracking:marker.updated': FleetSnapshot['markers'][number]
}

export interface RealtimeGateway {
  connect(): void
  disconnect(): void
  on<EventName extends keyof DispatchSocketEventMap>(event: EventName, handler: (payload: DispatchSocketEventMap[EventName]) => void): () => void
}
