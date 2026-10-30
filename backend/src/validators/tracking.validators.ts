import { z } from 'zod'

export const trackingTokenParamsSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/),
}).strict()

export const trackingOrderParamsSchema = z.object({
  orderId: z.string().uuid(),
}).strict()

export const trackingTokenBodySchema = z.object({
  expiresInDays: z.coerce.number().int().min(1).max(90).default(30),
}).strict()

export type TrackingTokenInput = z.infer<typeof trackingTokenBodySchema>
