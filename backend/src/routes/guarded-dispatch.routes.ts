import { Router } from 'express'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'
import { executeGuardedDispatch, previewGuardedDispatch } from '../controllers/guarded-dispatch.controller.js'

export const guardedDispatchRouter = Router()
guardedDispatchRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
guardedDispatchRouter.post('/orders/:orderId/preview', previewGuardedDispatch)
guardedDispatchRouter.post('/orders/:orderId/run', requireCsrfToken, executeGuardedDispatch)
