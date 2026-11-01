import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { InlineNotice } from '../components/ui/InlineNotice'
import { Input } from '../components/ui/Input'
import { AuthApiError } from '../services/auth-service'

const dashboardRoles = new Set(['ADMIN', 'DISPATCHER'])
const destinationForRole = (role: string, requestedDestination?: unknown) => role === 'DRIVER' ? '/driver' : dashboardRoles.has(role) ? safeDestination(requestedDestination) : '/unauthorized'

const safeDestination = (value: unknown) => typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard'

export function LoginPage() {
  const { initializationError, login, status, user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (status === 'authenticated' && user) {
    return <Navigate replace to={destinationForRole(user.role)} />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const authenticatedUser = await login(email.trim(), password)
      const from = (location.state as { from?: unknown } | null)?.from
      navigate(destinationForRole(authenticatedUser.role, from), { replace: true })
    } catch (loginError: unknown) {
      setError(loginError instanceof AuthApiError ? loginError.message : 'Unable to sign in. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return <main className="grid min-h-screen place-items-center bg-surface-canvas px-4 py-8">
    <div className="w-full max-w-[430px]">
      <div className="mb-6 flex items-center justify-center gap-3" aria-label="DispatchIQ">
        <span className="grid size-[44px] place-items-center rounded-[12px] bg-brand-primary text-[24px] font-bold text-white">D</span>
        <span className="text-[26px] font-bold tracking-tight text-text-primary">Dispatch<span className="text-brand-primary">IQ</span></span>
      </div>
      <Card padding="lg" className="shadow-sm">
        <header className="text-center">
          <h1 className="text-[24px] font-bold tracking-tight text-text-primary">Operations sign in</h1>
          <p className="mt-2 text-sm text-text-secondary">Use your authorized DispatchIQ account to access the control center.</p>
        </header>
        <form className="mt-7 grid gap-4" onSubmit={handleSubmit}>
          {(error || initializationError) && <InlineNotice tone="danger">{error ?? initializationError}</InlineNotice>}
          <Input label="Email address" name="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} startAdornment={<Mail size={16} aria-hidden="true" />} />
          <Input
            label="Password"
            name="password"
            type={isPasswordVisible ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            startAdornment={<LockKeyhole size={16} aria-hidden="true" />}
            endAdornment={
              <button
                type="button"
                className="grid size-8 shrink-0 place-items-center rounded-control text-text-secondary transition-colors hover:bg-surface-canvas hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                aria-label={isPasswordVisible ? 'Hide password' : 'Show password'}
                title={isPasswordVisible ? 'Hide password' : 'Show password'}
                onClick={() => setIsPasswordVisible((visible) => !visible)}
              >
                {isPasswordVisible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            }
          />
          <Button type="submit" className="mt-2 w-full" isLoading={isSubmitting}>Sign in</Button>
        </form>
        <p className="mt-5 text-center text-[11px] leading-relaxed text-text-secondary">Authentication uses a secure server-side session. Credentials are never stored in the browser.</p>
      </Card>
    </div>
  </main>
}
