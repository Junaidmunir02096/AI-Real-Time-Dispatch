import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthApiError, authService, type AuthSession } from '../services/auth-service'
import { setGlobalCsrfToken } from '../services'
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [initializationError, setInitializationError] = useState<string | null>(null)

  useEffect(() => {
    setGlobalCsrfToken(session?.csrfToken ?? null)
  }, [session?.csrfToken])

  useEffect(() => {
    const controller = new AbortController()

    authService.me(controller.signal).then((currentSession) => {
      setSession(currentSession)
      setStatus('authenticated')
      setInitializationError(null)
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setSession(null)
      setStatus('unauthenticated')
      if (!(error instanceof AuthApiError && error.status === 401)) {
        setInitializationError(error instanceof Error ? error.message : 'Unable to verify the current session.')
      }
    })

    return () => controller.abort()
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const nextSession = await authService.login(email, password)
    setSession(nextSession)
    setStatus('authenticated')
    setInitializationError(null)
    return nextSession.user
  }, [])

  const logout = useCallback(async () => {
    const csrfToken = session?.csrfToken
    try {
      if (csrfToken) await authService.logout(csrfToken)
    } finally {
      setSession(null)
      setStatus('unauthenticated')
    }
  }, [session?.csrfToken])

  const value = useMemo<AuthContextValue>(() => ({
    csrfToken: session?.csrfToken ?? null,
    initializationError,
    login,
    logout,
    status,
    user: session?.user ?? null,
  }), [initializationError, login, logout, session?.csrfToken, session?.user, status])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
