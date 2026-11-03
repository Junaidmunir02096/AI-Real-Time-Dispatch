import { Router } from 'express'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'
import { listSettings, updateCompanySettings, updateDispatchSettings, updateNotificationSettings } from '../controllers/settings.controller.js'

export const settingsRouter = Router()
settingsRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
settingsRouter.get('/', listSettings)
settingsRouter.put('/company', requireCsrfToken, updateCompanySettings)
settingsRouter.put('/dispatch', requireCsrfToken, updateDispatchSettings)
settingsRouter.put('/notifications', requireCsrfToken, updateNotificationSettings)
