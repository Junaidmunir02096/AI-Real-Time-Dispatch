import type { AnalyticsRange, AnalyticsReport, Assignment, CompanySettings, DashboardOverview, DispatchOrder, DispatchPreferences, DispatchRecommendation, FleetDriver, FleetSnapshot, NotificationSettings, OperationsOrder, OrderPriority, WorkspaceSettings } from '../types/dispatch'

export interface CreateDriverInput {
  capacity: number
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
}

export type UpdateOrderInput = Partial<CreateOrderInput>

export interface AssignmentApprovalInput {
  driverId: string
  orderId: string
  recommendationId: string
}

export interface DriverService {
  create(input: CreateDriverInput): Promise<FleetDriver>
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

export interface TrackingService {
  getFleetSnapshot(): Promise<FleetSnapshot>
}

export interface AnalyticsService {
  getReport(range: AnalyticsRange): Promise<AnalyticsReport>
}

export interface DashboardService {
  getOverview(): Promise<DashboardOverview>
}

export interface SettingsService {
  get(): Promise<WorkspaceSettings>
  saveCompany(input: CompanySettings): Promise<CompanySettings>
  saveDispatch(input: DispatchPreferences): Promise<DispatchPreferences>
  saveNotifications(input: NotificationSettings): Promise<NotificationSettings>
}

export interface AppServices {
  analytics: AnalyticsService
  assignments: AssignmentService
  dashboard: DashboardService
  drivers: DriverService
  orders: OrderService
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
