import { Router } from 'express'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireRoles } from '../middleware/authentication.middleware.js'
import { queryCopilot } from '../controllers/copilot.controller.js'

export const copilotRouter = Router()
copilotRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
copilotRouter.post('/query', queryCopilot)
