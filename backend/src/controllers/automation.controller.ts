import type { RequestHandler } from 'express'
import { getAutomationCenter, updateAutomationPolicy, pauseAutomationPolicy, triggerAutomationEvent, emergencyStop } from '../services/automation.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { automationEventBodySchema, automationHistoryQuerySchema, automationPolicyBodySchema, automationPolicyParamsSchema } from '../validators/automation.validators.js'

export const listAutomationCenter: RequestHandler = async (request, response) => {
  const query = automationHistoryQuerySchema.parse(request.query)
  sendSuccess(request, response, await getAutomationCenter(getAuthenticationContext(request), query.workflow, query.status))
}

export const updatePolicy: RequestHandler = async (request, response) => {
  const params = automationPolicyParamsSchema.parse(request.params)
  const body = automationPolicyBodySchema.parse(request.body)
  sendSuccess(request, response, await updateAutomationPolicy(getAuthenticationContext(request), params.workflow, body.mode, body.maxRetries, body.maxPickupEtaMinutes, body.maxActiveOrders, body.locationFreshnessSeconds, request.requestId))
}

export const pausePolicy: RequestHandler = async (request, response) => {
  const params = automationPolicyParamsSchema.parse(request.params)
  sendSuccess(request, response, await pauseAutomationPolicy(getAuthenticationContext(request), params.workflow, true, request.requestId))
}

export const resumePolicy: RequestHandler = async (request, response) => {
  const params = automationPolicyParamsSchema.parse(request.params)
  sendSuccess(request, response, await pauseAutomationPolicy(getAuthenticationContext(request), params.workflow, false, request.requestId))
}

export const runAutomation: RequestHandler = async (request, response) => {
  sendSuccess(request, response, await triggerAutomationEvent(getAuthenticationContext(request), automationEventBodySchema.parse(request.body), request.requestId), { statusCode: 202 })
}

export const stopAutomations: RequestHandler = async (request, response) => {
  sendSuccess(request, response, await emergencyStop(getAuthenticationContext(request), request.requestId))
}
