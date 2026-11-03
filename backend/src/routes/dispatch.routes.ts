import { Router } from 'express'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'
import { executeGuardedDispatch, previewGuardedDispatch } from '../controllers/guarded-dispatch.controller.js'

export const dispatchRouter = Router()
dispatchRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
dispatchRouter.post('/orders/:orderId/recommendation', previewGuardedDispatch)
dispatchRouter.post('/orders/:orderId/approve', requireCsrfToken, async (request, response, next) => {
  request.body = { dryRun: false, mode: 'manual' }
  await executeGuardedDispatch(request, response, next)
})
