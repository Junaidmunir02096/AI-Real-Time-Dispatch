import { z } from 'zod'

const evidenceUploadSchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  data: z.string().min(1).max(7_000_000),
  fileName: z.string().trim().min(1).max(120),
}).strict()

export const deliveryProofBodySchema = z.object({
  recipientName: z.string().trim().min(2).max(160),
  notes: z.string().trim().max(1000).optional(),
  photo: evidenceUploadSchema.optional(),
  signature: evidenceUploadSchema.optional(),
}).strict()

export const deliveryFailureBodySchema = z.object({
  reason: z.enum(['recipient_unavailable', 'incorrect_address', 'customer_refused', 'other']),
  notes: z.string().trim().min(3).max(1000).optional(),
}).strict()

export const deliveryRetryBodySchema = z.object({
  retryScheduledAt: z.string().datetime({ offset: true }).optional(),
}).strict()

export const evidenceParamsSchema = z.object({
  orderId: z.string().uuid(),
  kind: z.enum(['photo', 'signature']),
}).strict()

export type DeliveryProofInput = z.infer<typeof deliveryProofBodySchema>
export type DeliveryFailureInput = z.infer<typeof deliveryFailureBodySchema>
export type DeliveryRetryInput = z.infer<typeof deliveryRetryBodySchema>
