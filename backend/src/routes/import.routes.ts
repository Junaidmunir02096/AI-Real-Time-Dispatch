import { Router } from 'express'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'
import { confirmOrderImport, downloadOrderTemplate, listOrderImports, previewOrderImport } from '../controllers/import.controller.js'

export const importRouter = Router()
importRouter.use(requireAuthentication, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER))
importRouter.get('/template', downloadOrderTemplate)
importRouter.get('/history', listOrderImports)
importRouter.post('/preview', requireCsrfToken, previewOrderImport)
importRouter.post('/:jobId/confirm', requireCsrfToken, confirmOrderImport)
