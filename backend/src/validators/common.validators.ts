import { z } from 'zod'

export const entityIdSchema = z.string().trim().min(1).max(128)

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
})
