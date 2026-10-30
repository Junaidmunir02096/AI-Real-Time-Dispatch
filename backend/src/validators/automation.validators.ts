import { z } from 'zod'

export const automationWorkflowSchema = z.enum([
  'new_order_dispatch_recommendation',
  'safe_automatic_order_assignment',
  'delay_risk_monitoring',
  'offline_driver_detection',
  'recovery_recommendation',
  'daily_operational_summary',
])

export const automationModeSchema = z.enum(['disabled', 'recommend', 'auto'])
export const automationPolicyParamsSchema = z.object({ workflow: automationWorkflowSchema }).strict()
export const automationPolicyBodySchema = z.object({
  mode: automationModeSchema,
  maxRetries: z.number().int().min(0).max(5).default(3),
  maxPickupEtaMinutes: z.number().int().min(1).max(240).default(45),
  maxActiveOrders: z.number().int().min(1).max(20).default(3),
  locationFreshnessSeconds: z.number().int().min(30).max(3600).default(300),
}).strict()
export const automationEventBodySchema = z.object({
  workflow: automationWorkflowSchema,
  eventKey: z.string().trim().min(1).max(240),
  triggerReason: z.string().trim().min(1).max(1000),
  shouldFail: z.boolean().default(false),
}).strict()
export const automationRunParamsSchema = z.object({ runId: z.string().uuid() }).strict()
export const automationHistoryQuerySchema = z.object({
  workflow: automationWorkflowSchema.optional(),
  status: z.enum(['queued', 'running', 'succeeded', 'failed', 'dead_letter', 'skipped', 'paused']).optional(),
}).strict()

export type AutomationEventInput = z.infer<typeof automationEventBodySchema>
