import { z } from 'zod'

export const entityIdSchema = z.string().trim().min(1).max(128)

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
})

export const sortOrderSchema = z.enum(['asc', 'desc']).default('asc')
export const uuidParamsSchema = z.object({ id: z.string().uuid() })
