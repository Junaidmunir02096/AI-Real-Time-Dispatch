import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '../auth/ProtectedRoute'
import { AppLayout } from '../components/layout/AppLayout'
import { DashboardPage } from '../pages/DashboardPage'
import { DispatchPage } from '../pages/DispatchPage'
import { FleetPage } from '../pages/FleetPage'
import { OrdersPage } from '../pages/OrdersPage'
import { DriversPage } from '../pages/DriversPage'
import { SettingsPage } from '../pages/SettingsPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { PageLoadingSkeleton } from '../components/ui/States'
import { LoginPage } from '../pages/LoginPage'
import { UnauthorizedPage } from '../pages/UnauthorizedPage'
import { DriverDashboardPage } from '../pages/DriverDashboardPage'
import { PublicTrackingPage } from '../pages/PublicTrackingPage'
import { RoutePlanningPage } from '../pages/RoutePlanningPage'
import { IncidentCenterPage } from '../pages/IncidentCenterPage'

const AnalyticsPage = lazy(async () => ({ default: (await import('../pages/AnalyticsPage')).AnalyticsPage }))
const dashboardRoles = ['ADMIN', 'DISPATCHER'] as const
const driverRoles = ['DRIVER'] as const

export function App() {
  return <Routes><Route path="/login" element={<LoginPage />} /><Route path="/unauthorized" element={<UnauthorizedPage />} /><Route path="/track/:token" element={<PublicTrackingPage />} /><Route element={<ProtectedRoute allowedRoles={driverRoles} />}><Route path="/driver" element={<DriverDashboardPage />} /></Route><Route element={<ProtectedRoute allowedRoles={dashboardRoles} />}><Route element={<AppLayout><Outlet /></AppLayout>}><Route path="/" element={<Navigate replace to="/dashboard" />} /><Route path="/dashboard" element={<DashboardPage />} /><Route path="/fleet" element={<FleetPage />} /><Route path="/orders" element={<OrdersPage />} /><Route path="/dispatch" element={<DispatchPage />} /><Route path="/routes" element={<RoutePlanningPage />} /><Route path="/incidents" element={<IncidentCenterPage />} /><Route path="/drivers" element={<DriversPage />} /><Route path="/analytics" element={<Suspense fallback={<PageLoadingSkeleton />}><AnalyticsPage /></Suspense>} /><Route path="/settings" element={<SettingsPage />} /><Route path="*" element={<NotFoundPage />} /></Route></Route></Routes>
}
