import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { DashboardPage } from '../pages/DashboardPage'
import { DispatchPage } from '../pages/DispatchPage'
import { FleetPage } from '../pages/FleetPage'
import { OrdersPage } from '../pages/OrdersPage'
import { DriversPage } from '../pages/DriversPage'
import { SettingsPage } from '../pages/SettingsPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { PageLoadingSkeleton } from '../components/ui/States'

const AnalyticsPage = lazy(async () => ({ default: (await import('../pages/AnalyticsPage')).AnalyticsPage }))

export function App() {
  return <AppLayout><Routes><Route path="/" element={<Navigate replace to="/dashboard" />} /><Route path="/dashboard" element={<DashboardPage />} /><Route path="/fleet" element={<FleetPage />} /><Route path="/orders" element={<OrdersPage />} /><Route path="/dispatch" element={<DispatchPage />} /><Route path="/drivers" element={<DriversPage />} /><Route path="/analytics" element={<Suspense fallback={<PageLoadingSkeleton />}><AnalyticsPage /></Suspense>} /><Route path="/settings" element={<SettingsPage />} /><Route path="*" element={<NotFoundPage />} /></Routes></AppLayout>
}
