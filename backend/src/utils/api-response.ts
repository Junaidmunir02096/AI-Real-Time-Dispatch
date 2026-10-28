import type { Request, Response } from 'express'
import type { ApiSuccessBody } from '../types/api.js'

interface SuccessOptions<Meta> {
  meta?: Meta
  statusCode?: number
}

export function sendSuccess<T, Meta = never>(request: Request, response: Response, data: T, options: SuccessOptions<Meta> = {}) {
  const body: ApiSuccessBody<T, Meta> = {
    data,
    requestId: request.requestId,
    ...(options.meta === undefined ? {} : { meta: options.meta }),
  }

  return response.status(options.statusCode ?? 200).json(body)
}
