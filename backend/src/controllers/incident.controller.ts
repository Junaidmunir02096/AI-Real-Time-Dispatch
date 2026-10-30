import type { RequestHandler } from 'express'
import { getIncidents, scanIncidents, decideRecovery } from '../services/incident.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { incidentDecisionBodySchema, incidentListQuerySchema, incidentScanBodySchema, recommendationParamsSchema } from '../validators/incident.validators.js'

export const listOperationalIncidents: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const query = incidentListQuerySchema.parse(request.query)
  sendSuccess(request, response, await getIncidents(context, query.status))
}

export const scanOperationalIncidents: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  sendSuccess(request, response, await scanIncidents(context, incidentScanBodySchema.parse(request.body), request.requestId))
}

export const decideOperationalRecovery: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const params = recommendationParamsSchema.parse(request.params)
  const body = incidentDecisionBodySchema.parse(request.body)
  sendSuccess(request, response, await decideRecovery(context, params.incidentId, params.recommendationId, body.decision, request.requestId))
}
