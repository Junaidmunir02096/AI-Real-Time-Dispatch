import type { RequestHandler } from 'express'
import { transitionOrder } from '../services/order.service.js'
import {
  endDriverDuty,
  acceptOwnAssignment as acceptDriverAssignment,
  getDriverOrder,
  getDriverOrders,
  getDriverPortal,
  recordDriverLocation,
  rejectOwnAssignment as rejectDriverAssignment,
  startDriverDuty,
} from '../services/driver-portal.service.js'
import { broadcastDriverDuty, broadcastDriverLocation, broadcastOrderStatus } from '../realtime/realtime-server.js'
import type { AuthenticationContext } from '../types/auth.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { driverLocationBodySchema, driverOrderParamsSchema, driverOrderStatusBodySchema, driverAssignmentBodySchema } from '../validators/driver-portal.validators.js'

export const getOwnDriverPortal: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  sendSuccess(request, response, await getDriverPortal(context))
}

export const startOwnDuty: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const result = await startDriverDuty(context, request.requestId)
  broadcastDriverDuty(context.user.organization.id, result)
  sendSuccess(request, response, result)
}

export const endOwnDuty: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const result = await endDriverDuty(context, request.requestId)
  broadcastDriverDuty(context.user.organization.id, result)
  sendSuccess(request, response, result)
}

export const saveOwnLocation: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const input = driverLocationBodySchema.parse(request.body)
  const result = await recordDriverLocation(context, input)
  broadcastDriverLocation(context.user.organization.id, result)
  sendSuccess(request, response, result, { statusCode: 201 })
}

export const listOwnOrders: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  sendSuccess(request, response, await getDriverOrders(context))
}

export const getOwnOrder: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = driverOrderParamsSchema.parse(request.params)
  sendSuccess(request, response, await getDriverOrder(context, orderId))
}

export const updateOwnOrderStatus: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { orderId } = driverOrderParamsSchema.parse(request.params)
  const parsed = driverOrderStatusBodySchema.parse(request.body)
  const result = await transitionOrder(context, orderId, parsed.version, parsed.status, parsed.note, request.requestId)
  broadcastOrderStatus(context.user.organization.id, { orderId, status: result.status, version: result.version })
  sendSuccess(request, response, result)
}

export const rejectOwnAssignment: RequestHandler = async (request, response) => {
  const context: AuthenticationContext = getAuthenticationContext(request)
  const { orderId } = driverOrderParamsSchema.parse(request.params)
  const result = await rejectDriverAssignment(context, orderId, request.requestId)
  sendSuccess(request, response, result)
}

export const acceptOwnAssignment: RequestHandler = async (request, response) => {
  const context: AuthenticationContext = getAuthenticationContext(request)
  const { orderId } = driverOrderParamsSchema.parse(request.params)
  const input = driverAssignmentBodySchema.parse(request.body)
  const result = input.action === 'accept'
    ? await acceptDriverAssignment(context, orderId, request.requestId)
    : await rejectDriverAssignment(context, orderId, request.requestId)
  if (context.user.driverId) {
    broadcastDriverDuty(context.user.organization.id, {
      driverId: context.user.driverId,
      isOnDuty: input.action === 'accept',
      status: input.action === 'accept' ? 'on_trip' : 'available',
    })
  }
  broadcastOrderStatus(context.user.organization.id, { orderId, status: result.orderStatus, version: result.version })
  sendSuccess(request, response, result)
}
