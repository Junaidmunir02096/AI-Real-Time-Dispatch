import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '../auth/ProtectedRoute'
import { AppLayout } from '../components/layout/AppLayout'
import { DashboardPage } from '../pages/DashboardPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { PageLoadingSkeleton } from '../components/ui/States'
import { LoginPage } from '../pages/LoginPage'
import { UnauthorizedPage } from '../pages/UnauthorizedPage'
import { AcceptInvitationPage } from '../pages/AcceptInvitationPage'

const DriverDashboardPage = lazy(async () => ({ default: (await import('../pages/DriverDashboardPage')).DriverDashboardPage }))
const PublicTrackingPage = lazy(async () => ({ default: (await import('../pages/PublicTrackingPage')).PublicTrackingPage }))
const DispatchPage = lazy(async () => ({ default: (await import('../pages/DispatchPage')).DispatchPage }))
const FleetPage = lazy(async () => ({ default: (await import('../pages/FleetPage')).FleetPage }))
const OrdersPage = lazy(async () => ({ default: (await import('../pages/OrdersPage')).OrdersPage }))
const DriversPage = lazy(async () => ({ default: (await import('../pages/DriversPage')).DriversPage }))
const SettingsPage = lazy(async () => ({ default: (await import('../pages/SettingsPage')).SettingsPage }))
const RoutePlanningPage = lazy(async () => ({ default: (await import('../pages/RoutePlanningPage')).RoutePlanningPage }))
const IncidentCenterPage = lazy(async () => ({ default: (await import('../pages/IncidentCenterPage')).IncidentCenterPage }))
const ImportReportingPage = lazy(async () => ({ default: (await import('../pages/ImportReportingPage')).ImportReportingPage }))
const AutomationCenterPage = lazy(async () => ({ default: (await import('../pages/AutomationCenterPage')).AutomationCenterPage }))
const DelayRiskPage = lazy(async () => ({ default: (await import('../pages/DelayRiskPage')).DelayRiskPage }))
const OperationsCopilotPage = lazy(async () => ({ default: (await import('../pages/OperationsCopilotPage')).OperationsCopilotPage }))
const AnalyticsPage = lazy(async () => ({ default: (await import('../pages/AnalyticsPage')).AnalyticsPage }))
const dashboardRoles = ['ADMIN', 'DISPATCHER'] as const
const driverRoles = ['DRIVER'] as const

export function App() {
  return <Routes><Route path="/login" element={<LoginPage />} /><Route path="/accept-invitation" element={<AcceptInvitationPage />} /><Route path="/unauthorized" element={<UnauthorizedPage />} /><Route path="/track/:token" element={<Suspense fallback={<PageLoadingSkeleton />}><PublicTrackingPage /></Suspense>} /><Route element={<ProtectedRoute allowedRoles={driverRoles} />}><Route path="/driver" element={<Suspense fallback={<PageLoadingSkeleton />}><DriverDashboardPage /></Suspense>} /></Route><Route element={<ProtectedRoute allowedRoles={dashboardRoles} />}><Route element={<AppLayout><Suspense fallback={<PageLoadingSkeleton />}><Outlet /></Suspense></AppLayout>}><Route path="/" element={<Navigate replace to="/dashboard" />} /><Route path="/dashboard" element={<DashboardPage />} /><Route path="/fleet" element={<FleetPage />} /><Route path="/orders" element={<OrdersPage />} /><Route path="/dispatch" element={<DispatchPage />} /><Route path="/routes" element={<RoutePlanningPage />} /><Route path="/incidents" element={<IncidentCenterPage />} /><Route path="/drivers" element={<DriversPage />} /><Route path="/analytics" element={<AnalyticsPage />} /><Route path="/imports-reports" element={<ImportReportingPage />} /><Route path="/automations" element={<AutomationCenterPage />} /><Route path="/delay-risks" element={<DelayRiskPage />} /><Route path="/copilot" element={<OperationsCopilotPage />} /><Route path="/settings" element={<SettingsPage />} /><Route path="*" element={<NotFoundPage />} /></Route></Route></Routes>
}
