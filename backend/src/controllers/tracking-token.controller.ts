import type { RequestHandler } from 'express'
import { issueTrackingToken, revokeTrackingLink } from '../services/tracking.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { trackingOrderParamsSchema, trackingTokenBodySchema } from '../validators/tracking.validators.js'

export const issueTrackingLink: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = trackingOrderParamsSchema.parse(request.params)
  sendSuccess(request, response, await issueTrackingToken(context, orderId, trackingTokenBodySchema.parse(request.body), request.requestId), { statusCode: 201 })
}

export const revokeTrackingLinkRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = trackingOrderParamsSchema.parse(request.params)
  sendSuccess(request, response, await revokeTrackingLink(context, orderId, request.requestId))
}
