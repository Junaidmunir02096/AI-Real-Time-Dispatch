import type { RequestHandler } from 'express'
import { getFleetTrackingSnapshot } from '../services/tracking.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'

export const getFleetTracking: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  sendSuccess(request, response, await getFleetTrackingSnapshot(context))
}
