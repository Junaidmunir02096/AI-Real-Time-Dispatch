export interface ApiErrorBody {
  error: {
    code: string
    details?: unknown
    message: string
  }
  requestId: string
}

export interface ApiSuccessBody<T, Meta = unknown> {
  data: T
  meta?: Meta
  requestId: string
}
