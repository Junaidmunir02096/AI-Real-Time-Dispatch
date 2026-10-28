import type { RequestHandler } from 'express'
import { logger } from '../utils/logger.js'

export const requestLoggerMiddleware: RequestHandler = (request, response, next) => {
  const startedAt = process.hrtime.bigint()

  response.once('finish', () => {
    const durationMilliseconds = Number(process.hrtime.bigint() - startedAt) / 1_000_000
    logger.info('HTTP request completed', {
      requestId: request.requestId,
      method: request.method,
      path: request.originalUrl,
      statusCode: response.statusCode,
      durationMs: Number(durationMilliseconds.toFixed(2)),
    })
  })

  next()
}
