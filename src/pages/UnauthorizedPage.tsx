import { ShieldAlert } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'

export function UnauthorizedPage() {
  const { logout, status, user } = useAuth()

  if (status === 'unauthenticated') return <Navigate replace to="/login" />

  return <main className="grid min-h-screen place-items-center bg-surface-canvas px-4 py-8">
    <Card className="w-full max-w-md text-center" padding="lg">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-status-warning-surface text-status-warning"><ShieldAlert size={22} aria-hidden="true" /></span>
      <h1 className="mt-4 text-2xl font-bold text-text-primary">Dashboard access restricted</h1>
      <p className="mt-2 text-sm text-text-secondary">{user?.displayName ?? 'This account'} is authenticated, but the assigned role cannot access the operations dashboard.</p>
      <Button className="mt-6" variant="secondary" onClick={() => void logout()}>Sign out</Button>
    </Card>
  </main>
}
