import { Router } from 'express'
import { authRouter } from './auth.routes.js'
import { dashboardRouter } from './dashboard.routes.js'
import { driverPortalRouter } from './driver-portal.routes.js'
import { driverRouter } from './driver.routes.js'
import { healthRouter } from './health.routes.js'
import { orderRouter } from './order.routes.js'
import { trackingRouter } from './tracking.routes.js'

export const apiRouter = Router()

apiRouter.use('/auth', authRouter)
apiRouter.use('/dashboard', dashboardRouter)
apiRouter.use('/driver', driverPortalRouter)
apiRouter.use('/drivers', driverRouter)
apiRouter.use('/health', healthRouter)
apiRouter.use('/orders', orderRouter)
apiRouter.use('/tracking', trackingRouter)
