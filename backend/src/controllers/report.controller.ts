import type { RequestHandler } from 'express'
import { getOperationalReport, exportOperationalReport } from '../services/report.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { reportQuerySchema } from '../validators/report.validators.js'
import { sendSuccess } from '../utils/api-response.js'

export const getReport: RequestHandler = async (request, response) => sendSuccess(request, response, await getOperationalReport(getAuthenticationContext(request), reportQuerySchema.parse(request.query)))
export const exportReport: RequestHandler = async (request, response) => sendSuccess(request, response, await exportOperationalReport(getAuthenticationContext(request), reportQuerySchema.parse(request.query)))
