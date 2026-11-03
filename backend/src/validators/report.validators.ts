import { z } from 'zod'

const reportDate = (endOfDay: boolean) => z.string().date().transform((value) => new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`))

export const reportQuerySchema = z.object({
  from: reportDate(false).optional(),
  to: reportDate(true).optional(),
  period: z.enum(['daily', 'weekly']).default('daily'),
}).strict()
  .refine((value) => !value.from || !value.to || value.from <= value.to, { message: 'from must be before to.' })
  .refine((value) => !value.from || !value.to || value.to.getTime() - value.from.getTime() <= 366 * 24 * 60 * 60 * 1000, { message: 'Report windows cannot exceed 366 days.' })
export type ReportQuery = z.infer<typeof reportQuerySchema>
