import { Router } from 'express'
import { cancelOrderRecord, createOrderRecord, getOrderDetails, listOrders, transitionOrderRecord, updateOrderRecord } from '../controllers/order.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'

export const orderRouter = Router()

orderRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))

orderRouter.get('/', listOrders)
orderRouter.post('/', requireCsrfToken, createOrderRecord)
orderRouter.get('/:orderId', getOrderDetails)
orderRouter.patch('/:orderId', requireCsrfToken, updateOrderRecord)
orderRouter.post('/:orderId/cancel', requireCsrfToken, cancelOrderRecord)
orderRouter.post('/:orderId/status', requireCsrfToken, transitionOrderRecord)
