import { Router } from 'express'
import { listAutomationCenter, pausePolicy, resumePolicy, runAutomation, stopAutomations, updatePolicy } from '../controllers/automation.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'

export const automationRouter = Router()
automationRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
automationRouter.get('/', listAutomationCenter)
automationRouter.patch('/:workflow', requireCsrfToken, updatePolicy)
automationRouter.post('/:workflow/pause', requireCsrfToken, pausePolicy)
automationRouter.post('/:workflow/resume', requireCsrfToken, resumePolicy)
automationRouter.post('/run', requireCsrfToken, runAutomation)
automationRouter.post('/emergency-stop', requireCsrfToken, stopAutomations)
