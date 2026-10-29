import type { RequestHandler } from 'express'
import { getDashboardOverview } from '../services/dashboard.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'

export const getDashboard: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  sendSuccess(request, response, await getDashboardOverview(context))
}
