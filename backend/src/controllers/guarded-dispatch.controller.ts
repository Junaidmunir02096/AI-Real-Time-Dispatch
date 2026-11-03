import type { RequestHandler } from 'express'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { previewGuardedAssignment, runGuardedAssignment } from '../services/guarded-dispatch.service.js'
import { guardedDispatchOrderParamsSchema, guardedDispatchRunBodySchema } from '../validators/guarded-dispatch.validators.js'

export const previewGuardedDispatch: RequestHandler = async (request, response) => {
  const { orderId } = guardedDispatchOrderParamsSchema.parse(request.params)
  sendSuccess(request, response, await previewGuardedAssignment(getAuthenticationContext(request), orderId, request.requestId))
}

export const executeGuardedDispatch: RequestHandler = async (request, response) => {
  const { orderId } = guardedDispatchOrderParamsSchema.parse(request.params)
  const body = guardedDispatchRunBodySchema.parse(request.body)
  sendSuccess(request, response, await runGuardedAssignment(getAuthenticationContext(request), orderId, body.dryRun, request.requestId, body.mode === 'auto'))
}
