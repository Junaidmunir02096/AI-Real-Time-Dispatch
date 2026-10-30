import { Router } from 'express'
import { getPublicTrackingRecord } from '../controllers/public-tracking.controller.js'
import { publicTrackingRateLimiter } from '../middleware/security.middleware.js'

export const publicTrackingRouter = Router()
publicTrackingRouter.get('/:token', publicTrackingRateLimiter, getPublicTrackingRecord)
