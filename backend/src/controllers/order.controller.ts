import type { RequestHandler } from 'express'
import { cancelOrderBodySchema, createOrderBodySchema, orderListQuerySchema, orderParamsSchema, transitionOrderBodySchema, updateOrderBodySchema } from '../validators/order.validators.js'
import { cancelOrder, createOrder, getOrder, getOrders, transitionOrder, updateOrder } from '../services/order.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { broadcastOrderStatus } from '../realtime/realtime-server.js'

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
  const result = await updateOrder(context, orderId, input, request.requestId)
  broadcastOrderStatus(context.user.organization.id, { orderId, status: result.status, version: result.version })
  sendSuccess(request, response, result)
}

export const cancelOrderRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  const input = cancelOrderBodySchema.parse(request.body)
  const result = await cancelOrder(context, orderId, input.version, input.reason, request.requestId)
  broadcastOrderStatus(context.user.organization.id, { orderId, status: result.status, version: result.version })
  sendSuccess(request, response, result)
}

export const transitionOrderRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = orderParamsSchema.parse(request.params)
  const input = transitionOrderBodySchema.parse(request.body)
  const result = await transitionOrder(
    context,
    orderId,
    input.version,
    input.status,
    input.note,
    request.requestId,
    input.simulatedAt ? new Date(input.simulatedAt) : undefined,
    input.driverLocation,
  )
  broadcastOrderStatus(context.user.organization.id, { orderId, status: result.status, version: result.version })
  sendSuccess(request, response, result)
}
