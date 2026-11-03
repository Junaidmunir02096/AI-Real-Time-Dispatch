import type { ApiClient, ApiPageMeta, ApiRequest, ApiResponse } from './api-contract'

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1'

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
  async request<T>(request: ApiRequest): Promise<ApiResponse<T>> {
    const init: RequestInit = {
      method: request.method,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...request.headers,
      },
      ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
    }

    const path = request.path.startsWith('/') ? request.path : `/${request.path}`
    const url = new URL(baseUrl + path)

    const response = await fetch(url, init)
    return handleResponse<T>(response)
  }
}
