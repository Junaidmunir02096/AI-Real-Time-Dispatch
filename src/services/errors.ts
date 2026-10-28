export interface ApiErrorLike {
  code?: string
  message: string
  status?: number
}

export class ServiceError extends Error implements ApiErrorLike {
  code?: string
  status?: number

  constructor(message: string, options: Omit<ApiErrorLike, 'message'> = {}) {
    super(message)
    this.name = 'ServiceError'
    this.code = options.code
    this.status = options.status
  }
}
