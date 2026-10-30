import { z } from 'zod'

export const delayRiskParamsSchema = z.object({ predictionId: z.string().uuid() }).strict()
