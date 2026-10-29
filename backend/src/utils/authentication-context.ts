import type { Request } from 'express'
import { AppError } from '../errors/app-error.js'

export function getAuthenticationContext(request: Request) {
  if (!request.auth) {
    throw new AppError({ code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required.', statusCode: 401 })
  }
  return request.auth
}
