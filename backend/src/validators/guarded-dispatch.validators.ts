import { z } from 'zod'

export const guardedDispatchOrderParamsSchema = z.object({ orderId: z.string().uuid() }).strict()
export const guardedDispatchRunBodySchema = z.object({
  dryRun: z.boolean().default(true),
  mode: z.enum(['auto', 'manual']).default('auto'),
}).strict()
