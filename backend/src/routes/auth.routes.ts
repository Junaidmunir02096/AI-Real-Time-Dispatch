import { Router } from 'express'
import { acceptInvitationUser, getCurrentUser, loginUser, logoutUser } from '../controllers/auth.controller.js'
import { requireAuthentication, requireCsrfToken } from '../middleware/authentication.middleware.js'
import { loginRateLimiter } from '../middleware/security.middleware.js'

export const authRouter = Router()

authRouter.post('/login', loginRateLimiter, loginUser)
authRouter.post('/accept-invitation', loginRateLimiter, acceptInvitationUser)
authRouter.get('/me', requireAuthentication, getCurrentUser)
authRouter.post('/logout', requireAuthentication, requireCsrfToken, logoutUser)
