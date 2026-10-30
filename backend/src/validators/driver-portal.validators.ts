import { z } from 'zod'

export const driverLocationBodySchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  accuracyMeters: z.number().finite().min(0).max(10_000).optional(),
  recordedAt: z.string().datetime({ offset: true }),
}).strict()

export const driverOrderParamsSchema = z.object({ orderId: z.string().uuid() })

export const driverOrderStatusBodySchema = z.object({
  status: z.enum(['in_transit', 'delivered']),
  note: z.string().trim().min(3).max(500).optional(),
  version: z.coerce.number().int().positive(),
}).strict()

export const driverAssignmentBodySchema = z.object({
  action: z.enum(['accept', 'reject']),
  note: z.string().trim().optional(),
}).strict()

export type DriverLocationInput = z.infer<typeof driverLocationBodySchema>
export type DriverAssignmentAction = z.infer<typeof driverAssignmentBodySchema>['action']
