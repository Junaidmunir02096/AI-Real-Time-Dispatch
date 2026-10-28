import type { RequestHandler } from 'express'
import { AppError } from '../errors/app-error.js'

export const notFoundMiddleware: RequestHandler = (request, _response, next) => {
  next(new AppError({
    code: 'ROUTE_NOT_FOUND',
    message: `Route ${request.method} ${request.originalUrl} was not found.`,
    statusCode: 404,
  }))
}
