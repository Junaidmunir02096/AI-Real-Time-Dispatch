import type { RequestHandler } from 'express'
import { getDeliveryDetails, getDeliveryEvidence, reportDeliveryFailure, retryDelivery, submitDeliveryProof } from '../services/delivery.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { deliveryFailureBodySchema, deliveryProofBodySchema, deliveryRetryBodySchema, evidenceParamsSchema } from '../validators/delivery.validators.js'
import { orderParamsSchema } from '../validators/order.validators.js'

export const submitProof: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  sendSuccess(request, response, await submitDeliveryProof(context, orderId, deliveryProofBodySchema.parse(request.body), request.requestId), { statusCode: 201 })
}

export const reportFailure: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  sendSuccess(request, response, await reportDeliveryFailure(context, orderId, deliveryFailureBodySchema.parse(request.body), request.requestId), { statusCode: 201 })
}

export const retryFailedDelivery: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  sendSuccess(request, response, await retryDelivery(context, orderId, deliveryRetryBodySchema.parse(request.body), request.requestId))
}

export const getProofDetails: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  sendSuccess(request, response, await getDeliveryDetails(context, orderId))
}

export const getProofEvidence: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId, kind } = evidenceParamsSchema.parse(request.params)
  const evidence = await getDeliveryEvidence(context, orderId, kind)
  response.type(evidence.contentType).send(evidence.bytes)
}
