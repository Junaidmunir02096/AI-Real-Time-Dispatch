import { environment } from '../config/environment'

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

export class BrowserApiError extends Error {
  readonly code?: string
  readonly status: number

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'BrowserApiError'
    this.status = status
    this.code = code
  }
}

const apiBaseUrl = environment.apiBaseUrl.replace(/\/$/, '')

export async function browserApiRequest(path: string, init: RequestInit = {}, csrfToken?: string): Promise<unknown> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      ...init.headers,
    },
  })
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = isRecord(body) && isRecord(body.error) ? body.error : null
    throw new BrowserApiError(
      typeof error?.message === 'string' ? error.message : 'The request could not be completed.',
      response.status,
      typeof error?.code === 'string' ? error.code : undefined,
    )
  }
  if (!isRecord(body) || !('data' in body)) throw new BrowserApiError('The server returned an invalid response.', response.status)
  return body.data
}
