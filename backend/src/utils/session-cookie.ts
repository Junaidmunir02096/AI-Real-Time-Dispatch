import type { CookieOptions, Request, Response } from 'express'
import { env } from '../config/env.js'

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: env.SESSION_COOKIE_SAME_SITE,
  secure: env.NODE_ENV === 'production',
  path: '/',
  maxAge: env.SESSION_TTL_HOURS * 60 * 60 * 1000,
}

export function getSessionCookie(request: Request): string | null {
  const value: unknown = request.cookies?.[env.SESSION_COOKIE_NAME]
  return typeof value === 'string' && value.length > 0 ? value : null
}

export function setSessionCookie(response: Response, token: string) {
  response.cookie(env.SESSION_COOKIE_NAME, token, cookieOptions)
}

export function clearSessionCookie(response: Response) {
  response.clearCookie(env.SESSION_COOKIE_NAME, {
    httpOnly: cookieOptions.httpOnly,
    sameSite: cookieOptions.sameSite,
    secure: cookieOptions.secure,
    path: cookieOptions.path,
  })
}
