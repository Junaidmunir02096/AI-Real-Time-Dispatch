import { Router } from 'express'
import { decideOperationalRecovery, listOperationalIncidents, scanOperationalIncidents } from '../controllers/incident.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'

export const incidentRouter = Router()
incidentRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
incidentRouter.get('/', listOperationalIncidents)
incidentRouter.post('/scan', requireCsrfToken, scanOperationalIncidents)
incidentRouter.post('/:incidentId/recommendations/:recommendationId/decision', requireCsrfToken, decideOperationalRecovery)
