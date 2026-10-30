import { Router } from 'express'
import { issueTrackingLink, revokeTrackingLinkRecord } from '../controllers/tracking-token.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'

export const trackingTokenRouter = Router()
trackingTokenRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
trackingTokenRouter.post('/orders/:orderId', requireCsrfToken, issueTrackingLink)
trackingTokenRouter.delete('/orders/:orderId', requireCsrfToken, revokeTrackingLinkRecord)
