import { Router } from 'express'
import { getDashboard } from '../controllers/dashboard.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireRoles } from '../middleware/authentication.middleware.js'

export const dashboardRouter = Router()

dashboardRouter.get('/overview', requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER), getDashboard)
