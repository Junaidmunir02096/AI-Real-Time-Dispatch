import type { RequestHandler } from 'express'
import { getHealthStatus, getLivenessStatus, getReadinessStatus } from '../services/health.service.js'
import { sendSuccess } from '../utils/api-response.js'

export const getHealth: RequestHandler = async (request, response) => {
  const health = await getHealthStatus()
  sendSuccess(request, response, health, { statusCode: health.status === 'ok' ? 200 : 503 })
}

export const getLiveness: RequestHandler = (request, response) => {
  sendSuccess(request, response, getLivenessStatus())
}

export const getReadiness: RequestHandler = async (request, response) => {
  const readiness = await getReadinessStatus()
  sendSuccess(request, response, readiness, { statusCode: readiness.status === 'ok' ? 200 : 503 })
}
