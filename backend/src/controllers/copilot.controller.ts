import type { RequestHandler } from 'express'
import { answerCopilotQuestion } from '../services/copilot.service.js'
import { copilotQuerySchema } from '../validators/copilot.validators.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'

export const queryCopilot: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { question } = copilotQuerySchema.parse(request.body)
  sendSuccess(request, response, await answerCopilotQuestion(context, question, request.requestId))
}
