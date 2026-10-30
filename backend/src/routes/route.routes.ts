import { Router } from 'express'
import { approveRoutePlan, generateRoutePlan } from '../controllers/route.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'

export const routeRouter = Router()
routeRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
routeRouter.post('/drivers/:driverId/recommendation', requireCsrfToken, generateRoutePlan)
routeRouter.post('/plans/:routePlanId/approve', requireCsrfToken, approveRoutePlan)
