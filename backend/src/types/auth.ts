import type { UserRole } from '../generated/prisma/enums.js'

export interface AuthenticatedUser {
  displayName: string
  driverId: string | null
  email: string
  id: string
  organization: {
    id: string
    name: string
  }
  role: UserRole
}

export interface AuthenticationContext {
  csrfToken: string
  sessionId: string
  user: AuthenticatedUser
}
