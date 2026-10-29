import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { PageLoadingSkeleton } from '../components/ui/States'
import type { UserRole } from '../services/auth-service'
import { useAuth } from './useAuth'

export function ProtectedRoute({ allowedRoles }: { allowedRoles: readonly UserRole[] }) {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <main className="mx-auto min-h-screen w-full max-w-[1192px] bg-surface-canvas px-4 py-8 sm:px-[30px]"><PageLoadingSkeleton /></main>
  }

  if (!user) {
    return <Navigate replace to="/login" state={{ from: `${location.pathname}${location.search}` }} />
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate replace to="/unauthorized" />
  }

  return <Outlet />
}
