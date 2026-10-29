import { Router } from 'express'
import { authRouter } from './auth.routes.js'
import { dashboardRouter } from './dashboard.routes.js'
import { driverRouter } from './driver.routes.js'
import { healthRouter } from './health.routes.js'
import { orderRouter } from './order.routes.js'

export const apiRouter = Router()

apiRouter.use('/auth', authRouter)
apiRouter.use('/dashboard', dashboardRouter)
apiRouter.use('/drivers', driverRouter)
apiRouter.use('/health', healthRouter)
apiRouter.use('/orders', orderRouter)
