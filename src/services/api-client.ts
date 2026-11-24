import type { ApiClient, ApiPageMeta, ApiRequest, ApiResponse } from './api-contract'

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1'

/** Default request timeout in milliseconds. */
const REQUEST_TIMEOUT_MS = 30_000

const handleResponse = async <T>(response: Response): Promise<ApiResponse<T>> => {
  const data = await response.json().catch(() => ({})) as { data?: unknown; error?: { code?: string; message?: string }; message?: string; meta?: unknown }
  const errorMessage = data.error?.message ?? data.message

  if (response.status === 401) {
    throw new Error('Authentication required. Please log in again.', { cause: { status: 401, code: 'AUTHENTICATION_REQUIRED' } })
  }

  if (response.status === 403) {
    throw new Error('You are not authorized to perform this action.', { cause: { status: 403, code: 'AUTHORIZATION_DENIED' } })
  }

  if (response.status === 404) {
    throw new Error('The requested resource was not found.', { cause: { status: 404, code: 'ROUTE_NOT_FOUND' } })
  }

  if (response.status === 409) {
    throw new Error(errorMessage || 'Conflict. The data has changed. Refresh and try again.', { cause: { status: 409, code: data.error?.code ?? 'CONFLICT' } })
  }

  if (!response.ok) {
    throw new Error(errorMessage || 'Request failed.', { cause: { status: response.status, code: data.error?.code } })
  }

  return {
    body: {
      data: (data.data ?? data) as T,
      meta: data.meta as ApiPageMeta | undefined,
    },
    status: response.status,
  }
}

export class RestApiClient implements ApiClient {
  private csrfToken: string | null = null

  setCsrfToken(token: string | null) {
    this.csrfToken = token
  }

  getCsrfToken(): string | null {
    return this.csrfToken
  }

  async request<T>(request: ApiRequest): Promise<ApiResponse<T>> {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(new Error(`Request timed out after ${REQUEST_TIMEOUT_MS}ms`)), REQUEST_TIMEOUT_MS)

    const isMutating = request.method !== 'GET'
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...request.headers,
    }

    if (isMutating && this.csrfToken && !headers['X-CSRF-Token']) {
      headers['X-CSRF-Token'] = this.csrfToken
    }

    const init: RequestInit = {
      method: request.method,
      credentials: 'include',
      signal: controller.signal,
      headers,
      ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
    }

    const path = request.path.startsWith('/') ? request.path : `/${request.path}`
    const url = new URL(baseUrl + path)

    try {
      const response = await fetch(url, init)
      return await handleResponse<T>(response)
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`Request timed out. Please check your connection and try again.`, { cause: { code: 'REQUEST_TIMEOUT' } })
      }
      throw error
    } finally {
      clearTimeout(timeoutId)
    }
  }
}
