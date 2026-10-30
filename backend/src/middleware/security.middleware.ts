import { rateLimit } from 'express-rate-limit'
import { env } from '../config/env.js'
import { AppError } from '../errors/app-error.js'

export const apiRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (request) => request.path.endsWith('/health'),
  handler: (_request, _response, next) => {
    next(new AppError({
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests. Please try again later.',
      statusCode: 429,
    }))
  },
})

export const loginRateLimiter = rateLimit({
  windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
  limit: env.LOGIN_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_request, _response, next) => {
    next(new AppError({
      code: 'LOGIN_RATE_LIMIT_EXCEEDED',
      message: 'Too many login attempts. Please try again later.',
      statusCode: 429,
    }))
  },
})

export const publicTrackingRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_request, _response, next) => {
    next(new AppError({
      code: 'TRACKING_RATE_LIMIT_EXCEEDED',
      message: 'Too many tracking requests. Please try again later.',
      statusCode: 429,
    }))
  },
})
