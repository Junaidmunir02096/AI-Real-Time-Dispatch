import type { RequestHandler } from 'express'
import { acceptInvitationBodySchema, loginBodySchema } from '../validators/auth.validators.js'
import { acceptInvitation, login, logout } from '../services/auth.service.js'
import { clearSessionCookie, getSessionCookie, setSessionCookie } from '../utils/session-cookie.js'
import { sendSuccess } from '../utils/api-response.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'

export const loginUser: RequestHandler = async (request, response) => {
  const credentials = loginBodySchema.parse(request.body)
  const result = await login(credentials, {
    existingSessionToken: getSessionCookie(request),
    requestId: request.requestId,
  })

  setSessionCookie(response, result.sessionToken)
  sendSuccess(request, response, { user: result.user, csrfToken: result.csrfToken })
}

export const getCurrentUser: RequestHandler = (request, response) => {
  const context = getAuthenticationContext(request)
  sendSuccess(request, response, { user: context.user, csrfToken: context.csrfToken })
}

export const logoutUser: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  await logout(context, request.requestId)
  clearSessionCookie(response)
  sendSuccess(request, response, { message: 'Logged out successfully.' })
}

export const acceptInvitationUser: RequestHandler = async (request, response) => {
  const input = acceptInvitationBodySchema.parse(request.body)
  sendSuccess(request, response, await acceptInvitation(input, request.requestId))
}
