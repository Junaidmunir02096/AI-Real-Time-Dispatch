import type { RequestHandler } from 'express'
import { getHealthStatus } from '../services/health.service.js'
import { sendSuccess } from '../utils/api-response.js'

export const getHealth: RequestHandler = async (request, response) => {
  const health = await getHealthStatus()
  sendSuccess(request, response, health, { statusCode: health.status === 'ok' ? 200 : 503 })
}
