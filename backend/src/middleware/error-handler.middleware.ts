import type { ErrorRequestHandler } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { AppError } from '../errors/app-error.js'
import type { ApiErrorBody } from '../types/api.js'
import { logger } from '../utils/logger.js'

interface NormalizedError {
  code: string
  details?: unknown
  message: string
  statusCode: number
}

const isMalformedJsonError = (error: unknown) => {
  if (!(error instanceof SyntaxError) || typeof error !== 'object' || error === null) return false
  const candidate = error as { body?: unknown; status?: unknown }
  return candidate.status === 400 && candidate.body !== undefined
}

const isPayloadTooLargeError = (error: unknown) => typeof error === 'object' && error !== null && 'type' in error && error.type === 'entity.too.large'

const normalizeError = (error: unknown): NormalizedError => {
  if (error instanceof AppError) {
    return {
      code: error.code,
      message: error.message,
      statusCode: error.statusCode,
      ...(error.details === undefined ? {} : { details: error.details }),
    }
  }

  if (error instanceof z.ZodError) {
    return {
      code: 'VALIDATION_ERROR',
      message: 'The request contains invalid data.',
      statusCode: 422,
      details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    }
  }

  if (isMalformedJsonError(error)) {
    return {
      code: 'INVALID_JSON',
      message: 'The request body contains invalid JSON.',
      statusCode: 400,
    }
  }


  if (isPayloadTooLargeError(error)) {
    return {
      code: 'PAYLOAD_TOO_LARGE',
      message: 'The uploaded file exceeds the allowed size.',
      statusCode: 413,
    }
  }

  return {
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred.',
    statusCode: 500,
  }
}

export const errorHandlerMiddleware: ErrorRequestHandler = (error, request, response, next) => {
  if (response.headersSent) {
    next(error)
    return
  }

  const normalizedError = normalizeError(error)

  if (normalizedError.statusCode >= 500) {
    logger.error('Unhandled request error', error, {
      requestId: request.requestId,
      method: request.method,
      path: request.originalUrl,
    })
  } else if (env.NODE_ENV !== 'test') {
    logger.warn('Request rejected', {
      requestId: request.requestId,
      method: request.method,
      path: request.originalUrl,
      code: normalizedError.code,
      statusCode: normalizedError.statusCode,
    })
  }

  const body: ApiErrorBody = {
    error: {
      code: normalizedError.code,
      message: normalizedError.message,
      ...(normalizedError.details === undefined ? {} : { details: normalizedError.details }),
    },
    requestId: request.requestId,
  }

  response.status(normalizedError.statusCode).json(body)
}
