import type { RequestHandler } from 'express'
import type { UserRole } from '../generated/prisma/enums.js'
import { AppError } from '../errors/app-error.js'
import { authenticateSession } from '../services/auth.service.js'
import { secureTokenEquals } from '../security/session-token.js'
import { clearSessionCookie, getSessionCookie } from '../utils/session-cookie.js'

export const requireAuthentication: RequestHandler = async (request, response, next) => {
  try {
    request.auth = await authenticateSession(getSessionCookie(request))
    next()
  } catch (error) {
    clearSessionCookie(response)
    next(error)
  }
}

export const requireCsrfToken: RequestHandler = (request, _response, next) => {
  const csrfToken = request.header('x-csrf-token')

  if (!request.auth || !csrfToken || !secureTokenEquals(csrfToken, request.auth.csrfToken)) {
    next(new AppError({
      code: 'CSRF_VALIDATION_FAILED',
      message: 'The CSRF token is missing or invalid.',
      statusCode: 403,
    }))
    return
  }

  next()
}

export const requireRoles = (...allowedRoles: readonly UserRole[]): RequestHandler => (request, _response, next) => {
  if (!request.auth) {
    next(new AppError({ code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required.', statusCode: 401 }))
    return
  }

  if (!allowedRoles.includes(request.auth.user.role)) {
    next(new AppError({ code: 'AUTHORIZATION_DENIED', message: 'You do not have permission to perform this action.', statusCode: 403 }))
    return
  }

  next()
}
