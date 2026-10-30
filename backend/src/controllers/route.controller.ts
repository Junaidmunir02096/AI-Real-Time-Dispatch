import type { RequestHandler } from 'express'
import { approveRouteRecommendation, generateRouteRecommendation } from '../services/route.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { approveRoutePlanBodySchema, routeDriverParamsSchema, routePlanParamsSchema } from '../validators/route.validators.js'

export const generateRoutePlan: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { driverId } = routeDriverParamsSchema.parse(request.params)
  sendSuccess(request, response, await generateRouteRecommendation(context, driverId, request.requestId), { statusCode: 201 })
}

export const approveRoutePlan: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { routePlanId } = routePlanParamsSchema.parse(request.params)
  const input = approveRoutePlanBodySchema.parse(request.body)
  sendSuccess(request, response, await approveRouteRecommendation(context, routePlanId, input.version, request.requestId))
}
