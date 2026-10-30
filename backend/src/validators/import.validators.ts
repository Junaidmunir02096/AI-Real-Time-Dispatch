import { z } from 'zod'

export const duplicatePolicySchema = z.enum(['skip', 'abort'])
export const importJobParamsSchema = z.object({ jobId: z.string().uuid() })
export const importConfirmBodySchema = z.object({ csvSha256: z.string().regex(/^[a-f0-9]{64}$/), duplicatePolicy: duplicatePolicySchema })
export const importPreviewBodySchema = z.object({ fileName: z.string().trim().min(1).max(255).default('orders.csv'), csv: z.string().min(1).max(5_242_880) })
export const importConfirmPayloadSchema = importConfirmBodySchema.extend({ csv: z.string().min(1).max(5_242_880) })
export const importHistoryQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(50).default(20) })
export type DuplicatePolicy = z.infer<typeof duplicatePolicySchema>
