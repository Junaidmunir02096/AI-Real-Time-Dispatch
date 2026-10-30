import type { RequestHandler } from 'express'
import { getPublicTracking } from '../services/tracking.service.js'
import { trackingTokenParamsSchema } from '../validators/tracking.validators.js'
import { sendSuccess } from '../utils/api-response.js'

export const getPublicTrackingRecord: RequestHandler = async (request, response) => {
  const { token } = trackingTokenParamsSchema.parse(request.params)
  sendSuccess(request, response, await getPublicTracking(token))
}
