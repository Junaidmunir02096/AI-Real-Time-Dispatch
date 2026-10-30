import { Router } from 'express'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'
import { acknowledgeDeliveryDelayRisk, listDeliveryDelayRisks, scanDeliveryDelayRisks } from '../controllers/delay-risk.controller.js'

export const delayRiskRouter = Router()
delayRiskRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
delayRiskRouter.get('/', listDeliveryDelayRisks)
delayRiskRouter.post('/scan', requireCsrfToken, scanDeliveryDelayRisks)
delayRiskRouter.post('/:predictionId/acknowledge', requireCsrfToken, acknowledgeDeliveryDelayRisk)
