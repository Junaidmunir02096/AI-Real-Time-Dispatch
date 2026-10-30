import { createHash } from 'node:crypto'
import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { classifyCopilotQuestion, getCopilotReferences, getCopilotToolContext, getCopilotUsage, getCopilotUsageWindow } from '../repositories/copilot.repository.js'
import { completeCopilotAnswer } from './copilot-provider.js'
import { env } from '../config/env.js'
import type { AuthenticationContext } from '../types/auth.js'

export async function answerCopilotQuestion(context: AuthenticationContext, question: string, requestId: string) {
  const startedAt = Date.now()
  const intent = classifyCopilotQuestion(question)
  const usage = await getCopilotUsage(context.user.id, getCopilotUsageWindow())
  if (usage._count._all >= env.COPILOT_DAILY_REQUEST_LIMIT || (usage._sum.estimatedCostUsd ?? 0) >= env.COPILOT_DAILY_COST_LIMIT_USD) {
    throw new AppError({ code: 'COPILOT_COST_LIMIT_EXCEEDED', message: 'The daily Operations Copilot limit has been reached. Continue with the dashboard records or try again tomorrow.', statusCode: 429 })
  }

  const toolContext = await getCopilotToolContext(context.user.organization.id, intent)
  const questionHash = createHash('sha256').update(question).digest('hex')
  let completion: Awaited<ReturnType<typeof completeCopilotAnswer>>
  let status = 'succeeded'
  try {
    completion = await completeCopilotAnswer(question, toolContext)
  } catch (error) {
    status = 'failed'
    await prisma.copilotUsage.create({ data: { organizationId: context.user.organization.id, userId: context.user.id, intent, model: env.COPILOT_MODEL, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0, latencyMs: Date.now() - startedAt, status, questionHash } })
    throw error
  }
  const estimatedCostUsd = completion.inputTokens / 1_000_000 * env.COPILOT_INPUT_COST_PER_MILLION_USD + completion.outputTokens / 1_000_000 * env.COPILOT_OUTPUT_COST_PER_MILLION_USD
  const costLimitExceeded = (usage._sum.estimatedCostUsd ?? 0) + estimatedCostUsd > env.COPILOT_DAILY_COST_LIMIT_USD
  await prisma.copilotUsage.create({ data: { organizationId: context.user.organization.id, userId: context.user.id, intent, model: completion.model, inputTokens: completion.inputTokens, outputTokens: completion.outputTokens, estimatedCostUsd, latencyMs: Date.now() - startedAt, status: costLimitExceeded ? 'cost_limited' : status, questionHash } })
  if (costLimitExceeded) {
    throw new AppError({ code: 'COPILOT_COST_LIMIT_EXCEEDED', message: 'The daily Operations Copilot cost limit has been reached. Continue with the dashboard records or try again tomorrow.', statusCode: 429 })
  }
  await createAuditLog(prisma, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'copilot.query.completed', entityType: 'copilot_usage', entityId: questionHash.slice(0, 36), requestId, details: { intent, model: completion.model, latencyMs: Date.now() - startedAt } })
  return { answer: completion.answer, intent, generatedAt: new Date().toISOString(), references: getCopilotReferences(toolContext), method: 'llm-grounded-read-only-v1', usage: { inputTokens: completion.inputTokens, outputTokens: completion.outputTokens, estimatedCostUsd, latencyMs: Date.now() - startedAt } }
}
