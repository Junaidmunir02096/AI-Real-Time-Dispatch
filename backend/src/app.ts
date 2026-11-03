import cors, { type CorsOptions } from 'cors'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { AppError } from './errors/app-error.js'
import { errorHandlerMiddleware } from './middleware/error-handler.middleware.js'
import { notFoundMiddleware } from './middleware/not-found.middleware.js'
import { requestIdMiddleware } from './middleware/request-id.middleware.js'
import { requestLoggerMiddleware } from './middleware/request-logger.middleware.js'
import { apiRateLimiter } from './middleware/security.middleware.js'
import { apiRouter } from './routes/index.js'

const corsOptions: CorsOptions = {
  credentials: true,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-CSRF-Token', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id'],
  origin: (origin, callback) => {
    if (!origin || env.CORS_ORIGINS.includes(origin)) {
      callback(null, true)
      return
    }

    callback(new AppError({
      code: 'CORS_ORIGIN_DENIED',
      message: 'The request origin is not allowed.',
      statusCode: 403,
    }))
  },
}

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', env.TRUST_PROXY)
  app.set('json escape', true)

  app.use(requestIdMiddleware)
  app.use(requestLoggerMiddleware)
  app.use(helmet())
  app.use(cors(corsOptions))
  app.use(apiRateLimiter)
  app.use(cookieParser())
  app.use('/api/v1/order-imports', express.json({ limit: env.ORDER_IMPORT_MAX_BODY_BYTES }))
  app.use(express.json({ limit: '8mb' }))
  app.use(express.urlencoded({ extended: false, limit: '1mb' }))

  app.use('/api/v1', apiRouter)

  app.use(notFoundMiddleware)
  app.use(errorHandlerMiddleware)

  return app
}
