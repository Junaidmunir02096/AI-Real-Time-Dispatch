import { environment } from '../config/environment'

export type UserRole = 'ADMIN' | 'DISPATCHER' | 'DRIVER'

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

export interface AuthSession {
  csrfToken: string
  user: AuthenticatedUser
}

interface ApiSuccess<T> {
  data: T
  requestId: string
}

interface ApiFailure {
  error?: {
    code?: string
    message?: string
  }
}

export class AuthApiError extends Error {
  readonly code?: string
  readonly status: number

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'AuthApiError'
    this.status = status
    this.code = code
  }
}

const apiBaseUrl = environment.apiBaseUrl.replace(/\/$/, '')

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  })

  const body = await response.json().catch(() => null) as ApiSuccess<T> | ApiFailure | null

  if (!response.ok) {
    const failure = body as ApiFailure | null
    throw new AuthApiError(
      failure?.error?.message ?? 'The authentication service is unavailable.',
      response.status,
      failure?.error?.code,
    )
  }

  return (body as ApiSuccess<T>).data
}

export const authService = {
  login(email: string, password: string) {
    return request<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  },
  me(signal?: AbortSignal) {
    return request<AuthSession>('/auth/me', { signal })
  },
  logout(csrfToken: string) {
    return request<{ message: string }>('/auth/logout', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
    })
  },
}
