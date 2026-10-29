import type { RequestHandler } from 'express'
import { cancelOrderBodySchema, createOrderBodySchema, orderListQuerySchema, orderParamsSchema, transitionOrderBodySchema, updateOrderBodySchema } from '../validators/order.validators.js'
import { cancelOrder, createOrder, getOrder, getOrders, transitionOrder, updateOrder } from '../services/order.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'

export const listOrders: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const query = orderListQuerySchema.parse(request.query)
  const result = await getOrders(context, query)
  sendSuccess(request, response, result.items, { meta: { page: query.page, pageSize: query.pageSize, total: result.total } })
}

export const getOrderDetails: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  sendSuccess(request, response, await getOrder(context, orderId))
}

export const createOrderRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const input = createOrderBodySchema.parse(request.body)
  sendSuccess(request, response, await createOrder(context, input, request.requestId), { statusCode: 201 })
}

export const updateOrderRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  const input = updateOrderBodySchema.parse(request.body)
  sendSuccess(request, response, await updateOrder(context, orderId, input, request.requestId))
}

export const cancelOrderRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  const input = cancelOrderBodySchema.parse(request.body)
  sendSuccess(request, response, await cancelOrder(context, orderId, input.version, input.reason, request.requestId))
}

export const transitionOrderRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  const input = transitionOrderBodySchema.parse(request.body)
  sendSuccess(request, response, await transitionOrder(context, orderId, input.version, input.status, input.note, request.requestId))
}
