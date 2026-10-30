import { z } from 'zod'

export const incidentListQuerySchema = z.object({
  status: z.enum(['open', 'acknowledged', 'resolved', 'dismissed']).optional(),
}).strict()

export const incidentParamsSchema = z.object({ incidentId: z.string().uuid() }).strict()
export const recommendationParamsSchema = z.object({ incidentId: z.string().uuid(), recommendationId: z.string().uuid() }).strict()
export const incidentScanBodySchema = z.object({ routingAvailable: z.boolean().default(false) }).strict()
export const incidentDecisionBodySchema = z.object({ decision: z.enum(['approve', 'reject']) }).strict()

export type IncidentScanInput = z.infer<typeof incidentScanBodySchema>
