export interface AppErrorOptions {
  code: string
  details?: unknown
  message: string
  statusCode: number
}

export class AppError extends Error {
  readonly code: string
  readonly details?: unknown
  readonly statusCode: number

  constructor(options: AppErrorOptions) {
    super(options.message)
    this.name = 'AppError'
    this.code = options.code
    this.details = options.details
    this.statusCode = options.statusCode
  }
}
