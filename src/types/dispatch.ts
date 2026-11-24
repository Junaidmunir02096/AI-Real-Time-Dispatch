export type DriverStatus = 'available' | 'on_trip' | 'offline'
export interface CopilotReference {
  type: 'order' | 'incident'
  id: string
  label: string
  path: string
}

export interface CopilotAnswer {
  answer: string
  intent: string
  generatedAt: string
  method: 'llm-grounded-read-only-v1' | 'simulated-read-only-demo'
  references: readonly CopilotReference[]
  usage: {
    inputTokens: number
    outputTokens: number
    estimatedCostUsd: number
    latencyMs: number
  }
}
export type OrderPriority = 'normal' | 'high' | 'urgent'
export type OrderStatus = 'unassigned' | 'assigned' | 'in_transit' | 'delivered' | 'failed' | 'cancelled'
export type AssignmentStatus = 'recommended' | 'approved' | 'rejected'

export interface GeoPoint {
  latitude: number
  longitude: number
  label: string
}

export interface Driver {
  id: string
  name: string
  initials: string
  status: DriverStatus
  activeOrderCount: number
  currentLocation: GeoPoint
  rating: number
}

export interface FleetDriver extends Driver {
  version?: number
  accountEmail?: string
  accountStatus?: 'invited' | 'active'
  vehicleLabel: string
  vehicleType: string
  capacity: number
  deliveriesToday: number
  currentOrderId?: string
  isOnDuty?: boolean
  locationRecordedAt?: string | null
  locationStatus?: 'online' | 'stale' | 'offline'
}

export interface Order {
  id: string
  pickup: GeoPoint
  dropoff: GeoPoint
  priority: OrderPriority
  status: OrderStatus
  requestedAt: string
  estimatedDeliveryMinutes: number
}

export interface AssignmentReason {
  id: string
  title: string
  detail: string
}

export interface Assignment {
  id: string
  orderId: string
  driverId: string
  confidence: number
  pickupEtaMinutes: number
  status: AssignmentStatus
  reasons: AssignmentReason[]
}

export interface DashboardMetric {
  id: 'activeDeliveries' | 'onlineDrivers' | 'averageEta' | 'onTimeRate'
  label: string
  value: string
  trend: string
  trendDirection: 'positive' | 'neutral'
}

export type AnalyticsRange = '7d' | '30d'

export interface AnalyticsSummary {
  averageEta: string
  completedDeliveries: string
  onTimeRate: string
  utilization: string
}

export interface PerformanceTrendPoint {
  day: string
  deliveries: number
  etaMinutes: number
  onTimeRate: number
}

export interface DriverUtilizationPoint {
  deliveries: number
  name: string
  utilization: number
}

export type FleetMarkerTone = 'brand' | 'success' | 'warning'

export interface FleetMapMarker {
  id: string
  label: string
  driverId?: string
  status: DriverStatus
  tone: FleetMarkerTone
  x: number
  y: number
}

export interface RoutePlanStop {
  etaMinutes: number
  kind: 'pickup' | 'dropoff'
  label: string
  orderId: string
  sequence: number
}

export interface RoutePlanRecommendation {
  id?: string
  baselineOrderIds: readonly string[]
  computationTimeMs: number
  deadlineViolationCount: number
  driverId: string
  proposedOrderIds: readonly string[]
  routingSource: 'geographic-baseline-fallback'
  stops: readonly RoutePlanStop[]
  totalDistanceKm: number
  totalDurationMinutes: number
  version?: number
}

export type OperationalIncidentSeverity = 'low' | 'medium' | 'high' | 'critical'
export type RecoveryRecommendationStatus = 'proposed' | 'approved' | 'rejected'
export type RecoveryAction = 'wait_monitor' | 'contact_driver' | 'reassign_unpicked' | 'prioritize_urgent' | 'recalculate_route' | 'escalate_dispatcher'

export interface OperationalIncident {
  id: string
  title: string
  type: string
  severity: OperationalIncidentSeverity
  status: 'open' | 'acknowledged' | 'resolved' | 'dismissed'
  explanation: string
  impactEstimate: string | null
  driver: { id: string; name: string; referenceCode: string } | null
  order: { id: string; referenceCode: string; status: string } | null
  detectedAt: string
  recommendations: readonly {
    id: string
    action: RecoveryAction
    status: RecoveryRecommendationStatus
    reason: string
    estimatedImpact: string | null
    requiresApproval: boolean
  }[]
}

export type NotificationType = 'order_assigned' | 'assignment_accepted' | 'assignment_rejected' | 'delivery_delay' | 'driver_offline' | 'delivery_completed' | 'incident_escalated'
export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  message: string
  resourceType: string | null
  resourceId: string | null
  readAt: string | null
  createdAt: string
}

export interface ImportPreview {
  jobId: string
  fileSha256: string
  totalRows: number
  validRows: number
  invalidRows: number
  duplicateRows: number
  errors: readonly { line: number; errors: readonly string[] }[]
  duplicates: readonly { line: number; referenceCode: string; externalReference: string | null; reason: 'duplicate_in_file' | 'existing_order' }[]
  preview: readonly Record<string, string | number | boolean | null>[]
}

export interface ImportHistoryItem {
  id: string
  fileName: string
  status: string
  duplicatePolicy: string | null
  totalRows: number
  validRows: number
  invalidRows: number
  duplicateRows: number
  importedRows: number
  skippedRows: number
  rejectedRows: number
  createdAt: string
  completedAt: string | null
}

export interface OperationalReport {
  window: { from: string | null; to: string | null; period: 'daily' | 'weekly' }
  summary: {
    totalOrders: number
    completedDeliveries: number
    failedDeliveries: number
    averageDeliveryDurationMinutes: number | null
    onTimeDeliveryPercentage: number | null
    onTimeEvaluatedDeliveries: number
    exceptionCount: number
  }
  periodPerformance: readonly {
    periodStart: string
    totalOrders: number
    completedDeliveries: number
    failedDeliveries: number
    averageDeliveryDurationMinutes: number | null
    onTimeDeliveryPercentage: number | null
  }[]
  driverPerformance: readonly {
    driverId: string
    name: string
    referenceCode: string
    assigned: number
    completed: number
    failed: number
    rejected: number
    completionRate: number | null
    averageDeliveryDurationMinutes: number | null
  }[]
  dispatchStatistics: {
    recommendations: number
    approvals: number
    rejections: number
    overrides: number
    assignments: number
    completedAssignments: number
    rejectedAssignments: number
    averagePickupEtaMinutes: number | null
  }
  delayAndExceptions: {
    delayedDeliveries: number
    averageDelayMinutes: number | null
    exceptionCount: number
    reasons: readonly { reason: string; count: number }[]
  }
}

export type AutomationMode = 'disabled' | 'recommend' | 'auto'
export type AutomationRunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'dead_letter' | 'skipped' | 'paused'
export type AutomationWorkflow = 'new_order_dispatch_recommendation' | 'safe_automatic_order_assignment' | 'delay_risk_monitoring' | 'offline_driver_detection' | 'recovery_recommendation' | 'daily_operational_summary'

export interface AutomationPolicy {
  id: string
  workflow: AutomationWorkflow
  label: string
  mode: AutomationMode
  isPaused: boolean
  maxRetries: number
  maxPickupEtaMinutes: number
  maxActiveOrders: number
  locationFreshnessSeconds: number
  updatedAt: string
}

export interface AutomationRun {
  id: string
  workflow: AutomationWorkflow
  label: string
  eventKey: string
  mode: AutomationMode
  status: AutomationRunStatus
  attempt: number
  maxRetries: number
  triggerReason: string
  result: Record<string, unknown> | null
  errorMessage: string | null
  startedAt: string | null
  completedAt: string | null
  createdAt: string
}

export interface AutomationCenter {
  policies: readonly AutomationPolicy[]
  runs: readonly AutomationRun[]
}

export type DelayRiskLevel = 'low' | 'medium' | 'high' | 'unavailable'

export interface DelayRiskPrediction {
  id: string
  orderId: string
  referenceCode: string
  orderStatus: OrderStatus
  riskLevel: DelayRiskLevel
  method: string
  modelVersion: string
  predictionAt: string
  deadlineAt: string | null
  forecastDeliveryAt: string | null
  explanation: string
  suggestedAction: string
  acknowledgedAt: string | null
}

export interface DashboardDispatchRecommendation {
  assignmentId: string
  orderId: string
  priority: Extract<OrderPriority, 'high' | 'urgent'>
  pickupLabel: string
  dropoffLabel: string
  driverId: string
  driverName: string
  driverStatus: DriverStatus
  activeOrderCount: number
  pickupEtaMinutes: number
  confidence: number
}

export interface DashboardOverview {
  dispatchRecommendation?: DashboardDispatchRecommendation
  fleetMarkers: readonly FleetMapMarker[]
  metrics: readonly DashboardMetric[]
  recentDeliveries: readonly RecentDelivery[]
}

export interface DashboardMetrics {
  totalDrivers: number
  availableDrivers: number
  activeDeliveries: number
  completedDeliveries: number
  pendingRequests: number
  onTime: {
    evaluatedDeliveries: number
    onTimeDeliveries: number
    rate: number | null
  }
}

export interface RecentDelivery {
  id: string
  driverId: string
  driverName: string
  driverStatus: DriverStatus
  zone: string
  etaMinutes: number
  status: Extract<OrderStatus, 'in_transit' | 'delivered'>
}

export interface DispatchOrder extends Order {
  customerName: string
  referenceCode?: string
  requestedLabel: string
  version?: number
}

export interface OperationsOrder extends DispatchOrder {
  version: number
  assignedDriverName?: string
  deliveryProof?: {
    completedAt: string
    hasPhoto: boolean
    hasSignature: boolean
    recipientName: string
    notes: string | null
  } | null
  deliveryExceptions?: readonly {
    createdAt: string
    id: string
    notes: string | null
    reason: string
    resolvedAt: string | null
    retryScheduledAt: string | null
  }[]
  updatedLabel: string
}

export type DispatchPolicyVersion = 'nearest-eligible-v1' | 'workload-aware-v1'

export interface DispatchPolicyCandidate {
  driverId: string
  driverName: string
  pickupEtaMinutes: number
  activeOrderCount: number
  capacity: number
  distanceKm: number
  locationAgeSeconds: number
  score: number
  reasons: readonly string[]
}

export interface DispatchPolicyRanking {
  policyVersion: DispatchPolicyVersion
  policyLabel: string
  candidates: readonly DispatchPolicyCandidate[]
}

export interface DispatchIneligibleDriver {
  driverId: string
  driverName: string
  reasons: readonly string[]
}

export interface DispatchRecommendation {
  id: string
  orderId: string
  driverId: string
  compatibilityScore: number
  pickupEtaMinutes: number
  factors: readonly AssignmentReason[]
  heuristicScore?: number
  policies: {
    nearestEligible: DispatchPolicyRanking
    workloadAware: DispatchPolicyRanking
  }
  ineligibleDrivers: readonly DispatchIneligibleDriver[]
}

export interface FleetSnapshot {
  drivers: readonly FleetDriver[]
  markers: readonly FleetMapMarker[]
}

export interface AnalyticsReport {
  range: AnalyticsRange
  summary: AnalyticsSummary
  performance: readonly PerformanceTrendPoint[]
  driverUtilization: readonly DriverUtilizationPoint[]
}

export interface CompanySettings {
  baseCity: string
  companyName: string
  supportEmail: string
}

export interface DispatchPreferences {
  autoAssign: boolean
  defaultEtaMinutes: number
  maxActiveOrders: number
  serviceArea: string
}

export interface NotificationSettings {
  assignmentAlerts: boolean
  channel: 'in_app' | 'email'
  dailySummary: boolean
  newOrderAlerts: boolean
}

export interface WorkspaceSettings {
  company: CompanySettings
  dispatch: DispatchPreferences
  notifications: NotificationSettings
}
