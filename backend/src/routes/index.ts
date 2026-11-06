import { Router } from 'express'
import { authRouter } from './auth.routes.js'
import { dashboardRouter } from './dashboard.routes.js'
import { driverPortalRouter } from './driver-portal.routes.js'
import { driverRouter } from './driver.routes.js'
import { healthRouter } from './health.routes.js'
import { orderRouter } from './order.routes.js'
import { trackingRouter } from './tracking.routes.js'
import { deliveryRouter } from './delivery.routes.js'
import { publicTrackingRouter } from './public-tracking.routes.js'
import { trackingTokenRouter } from './tracking-token.routes.js'
import { routeRouter } from './route.routes.js'
import { incidentRouter } from './incident.routes.js'
import { notificationRouter } from './notification.routes.js'
import { importRouter } from './import.routes.js'
import { reportRouter } from './report.routes.js'
import { automationRouter } from './automation.routes.js'
import { delayRiskRouter } from './delay-risk.routes.js'
import { guardedDispatchRouter } from './guarded-dispatch.routes.js'
import { copilotRouter } from './copilot.routes.js'
import { dispatchRouter } from './dispatch.routes.js'
import { settingsRouter } from './settings.routes.js'
import { locationRouter } from './location.routes.js'

export const apiRouter = Router()

apiRouter.use('/auth', authRouter)
apiRouter.use('/dashboard', dashboardRouter)
apiRouter.use('/driver', driverPortalRouter)
apiRouter.use('/drivers', driverRouter)
apiRouter.use('/health', healthRouter)
apiRouter.use('/orders', orderRouter)
apiRouter.use('/tracking', trackingRouter)
apiRouter.use('/delivery', deliveryRouter)
apiRouter.use('/public-tracking', publicTrackingRouter)
apiRouter.use('/tracking-links', trackingTokenRouter)
apiRouter.use('/routes', routeRouter)
apiRouter.use('/incidents', incidentRouter)
apiRouter.use('/notifications', notificationRouter)
apiRouter.use('/order-imports', importRouter)
apiRouter.use('/reports', reportRouter)
apiRouter.use('/automations', automationRouter)
apiRouter.use('/delay-risks', delayRiskRouter)
apiRouter.use('/guarded-dispatch', guardedDispatchRouter)
apiRouter.use('/copilot', copilotRouter)
apiRouter.use('/dispatch', dispatchRouter)
apiRouter.use('/settings', settingsRouter)
apiRouter.use('/location', locationRouter)
