import type { RequestHandler } from 'express'
import { acknowledgeDelayRisk, listDelayRisks, scanDelayRisks } from '../services/delay-risk.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { delayRiskParamsSchema } from '../validators/delay-risk.validators.js'

export const listDeliveryDelayRisks: RequestHandler = async (request, response) => {
  sendSuccess(request, response, await listDelayRisks(getAuthenticationContext(request)))
}

export const scanDeliveryDelayRisks: RequestHandler = async (request, response) => {
  sendSuccess(request, response, await scanDelayRisks(getAuthenticationContext(request), request.requestId))
}

export const acknowledgeDeliveryDelayRisk: RequestHandler = async (request, response) => {
  const params = delayRiskParamsSchema.parse(request.params)
  sendSuccess(request, response, await acknowledgeDelayRisk(getAuthenticationContext(request), params.predictionId, request.requestId))
}
