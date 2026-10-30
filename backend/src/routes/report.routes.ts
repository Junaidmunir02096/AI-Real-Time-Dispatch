import { Router } from 'express'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireRoles } from '../middleware/authentication.middleware.js'
import { exportReport, getReport } from '../controllers/report.controller.js'

export const reportRouter = Router()
reportRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
reportRouter.get('/operational', getReport)
reportRouter.get('/operational/export', exportReport)
