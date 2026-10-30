import { z } from 'zod'

export const routeDriverParamsSchema = z.object({ driverId: z.string().uuid() }).strict()
export const routePlanParamsSchema = z.object({ routePlanId: z.string().uuid() }).strict()
export const approveRoutePlanBodySchema = z.object({ version: z.coerce.number().int().min(1) }).strict()

export type ApproveRoutePlanInput = z.infer<typeof approveRoutePlanBodySchema>
