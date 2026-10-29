import { Router } from 'express'
import {
  generateRecommendations,
  approveAndAssign,
  safeReassign,
  getUnassignedOrders,
  getAvailableDrivers,
} from '../services/dispatch.service.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'
import { sendSuccess } from '../utils/api-response.js'

export const dispatchRouter = Router()

// GET /api/v1/dispatch/recommendations?limit=5
dispatchRouter.get(
  '/recommendations',
  requireAuthentication,
  requireRoles(UserRole.ADMIN, UserRole.DISPATCHER),
  async (request, response) => {
    const { limit = '5' } = request.query
    const organizationId = (request as any).user.organization.id

    const recommendations = await generateRecommendations(organizationId, Number(limit))

    sendSuccess(request, response, recommendations)
  }
)

// GET /api/v1/dispatch/orders/unassigned
dispatchRouter.get(
  '/orders/unassigned',
  requireAuthentication,
  requireRoles(UserRole.ADMIN, UserRole.DISPATCHER),
  async (request, response) => {
    const organizationId = (request as any).user.organization.id

    const orders = await getUnassignedOrders(organizationId)

    sendSuccess(request, response, orders)
  }
)

// GET /api/v1/dispatch/drivers/available
dispatchRouter.get(
  '/drivers/available',
  requireAuthentication,
  requireRoles(UserRole.ADMIN, UserRole.DISPATCHER),
  async (request, response) => {
    const organizationId = (request as any).user.organization.id

    const drivers = await getAvailableDrivers(organizationId)

    sendSuccess(request, response, drivers)
  }
)

// POST /api/v1/dispatch/assign
dispatchRouter.post(
  '/assign',
  requireAuthentication,
  requireRoles(UserRole.ADMIN),
  requireCsrfToken,
  async (request, response) => {
    const organizationId = (request as any).user.organization.id
    const { orderId, driverId, note } = request.body
    const actorUserId = (request as any).user.id

    if (!orderId || !driverId) {
      throw new Error('orderId and driverId are required')
    }

    const result = await approveAndAssign(organizationId, orderId, driverId, actorUserId, note)

    sendSuccess(request, response, result, { statusCode: 201 })
  }
)

// POST /api/v1/dispatch/reassign
dispatchRouter.post(
  '/reassign',
  requireAuthentication,
  requireRoles(UserRole.ADMIN),
  requireCsrfToken,
  async (request, response) => {
    const organizationId = (request as any).user.organization.id
    const { orderId, newDriverId, note } = request.body
    const actorUserId = (request as any).user.id

    if (!orderId || !newDriverId) {
      throw new Error('orderId and newDriverId are required')
    }

    const result = await safeReassign(organizationId, orderId, newDriverId, actorUserId, note)

    sendSuccess(request, response, result, { statusCode: 201 })
  }
)