import { Router } from 'express'
import { getFleetTracking } from '../controllers/tracking.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireRoles } from '../middleware/authentication.middleware.js'

export const trackingRouter = Router()

trackingRouter.get('/fleet', requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER), getFleetTracking)
