import { Router } from 'express'
import { getProofDetails, getProofEvidence, reportFailure, retryFailedDelivery, submitProof } from '../controllers/delivery.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'

export const deliveryRouter = Router()
deliveryRouter.use(requireAuthentication)
deliveryRouter.post('/orders/:orderId/proof', requireCsrfToken, requireRoles(UserRole.DRIVER), submitProof)
deliveryRouter.post('/orders/:orderId/failure', requireCsrfToken, requireRoles(UserRole.DRIVER), reportFailure)
deliveryRouter.post('/orders/:orderId/retry', requireCsrfToken, requireRoles(UserRole.ADMIN, UserRole.DISPATCHER), retryFailedDelivery)
deliveryRouter.get('/orders/:orderId/proof', requireRoles(UserRole.ADMIN, UserRole.DISPATCHER, UserRole.DRIVER), getProofDetails)
deliveryRouter.get('/orders/:orderId/proof/:kind', requireRoles(UserRole.ADMIN, UserRole.DISPATCHER, UserRole.DRIVER), getProofEvidence)
