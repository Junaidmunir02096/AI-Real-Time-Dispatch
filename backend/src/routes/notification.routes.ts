import { Router } from 'express'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'
import { listNotificationPreferences, listNotifications, markAllNotificationsRead, markNotificationRead, saveNotificationPreferences } from '../controllers/notification.controller.js'

export const notificationRouter = Router()
notificationRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER, UserRole.DRIVER))
notificationRouter.get('/', listNotifications)
notificationRouter.get('/preferences', listNotificationPreferences)
notificationRouter.patch('/preferences', requireCsrfToken, saveNotificationPreferences)
notificationRouter.post('/read-all', requireCsrfToken, markAllNotificationsRead)
notificationRouter.post('/:notificationId/read', requireCsrfToken, markNotificationRead)
