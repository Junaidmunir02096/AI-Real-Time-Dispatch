import { createContext } from 'react'
import type { AuthenticatedUser } from '../services/auth-service'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface AuthContextValue {
  csrfToken: string | null
  initializationError: string | null
  login: (email: string, password: string) => Promise<AuthenticatedUser>
  logout: () => Promise<void>
  status: AuthStatus
  user: AuthenticatedUser | null
}

export const AuthContext = createContext<AuthContextValue | null>(null)
