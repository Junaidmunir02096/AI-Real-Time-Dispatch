import { Router } from 'express'
import { endOwnDuty, getOwnDriverPortal, getOwnOrder, listOwnOrders, saveOwnLocation, startOwnDuty, updateOwnOrderStatus, acceptOwnAssignment, rejectOwnAssignment } from '../controllers/driver-portal.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'

export const driverPortalRouter = Router()

driverPortalRouter.use(requireAuthentication, requireRoles(UserRole.DRIVER))
driverPortalRouter.get('/me', getOwnDriverPortal)
driverPortalRouter.post('/duty/start', requireCsrfToken, startOwnDuty)
driverPortalRouter.post('/duty/end', requireCsrfToken, endOwnDuty)
driverPortalRouter.post('/location', requireCsrfToken, saveOwnLocation)
driverPortalRouter.get('/orders', listOwnOrders)
driverPortalRouter.get('/orders/:orderId', getOwnOrder)
driverPortalRouter.post('/orders/:orderId/accept', requireCsrfToken, acceptOwnAssignment)
driverPortalRouter.post('/orders/:orderId/reject', requireCsrfToken, rejectOwnAssignment)
driverPortalRouter.post('/orders/:orderId/status', requireCsrfToken, updateOwnOrderStatus)
