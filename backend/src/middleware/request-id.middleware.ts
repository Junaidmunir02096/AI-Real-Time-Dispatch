import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'

const isSafeRequestId = (value: string) => /^[A-Za-z0-9._-]{1,128}$/.test(value)

export const requestIdMiddleware: RequestHandler = (request, response, next) => {
  const incomingRequestId = request.header('x-request-id')
  request.requestId = incomingRequestId && isSafeRequestId(incomingRequestId) ? incomingRequestId : randomUUID()
  response.setHeader('x-request-id', request.requestId)
  next()
}
