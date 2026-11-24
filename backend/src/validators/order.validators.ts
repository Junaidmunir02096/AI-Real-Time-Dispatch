import { z } from 'zod'
import { paginationQuerySchema, sortOrderSchema } from './common.validators.js'

export const orderPrioritySchema = z.enum(['normal', 'high', 'urgent'])
export const orderStatusSchema = z.enum(['unassigned', 'assigned', 'in_transit', 'delivered', 'failed', 'cancelled'])

const locationSchema = z.object({
  label: z.string().trim().min(2).max(240),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
}).strict().refine((location) => (location.latitude === undefined) === (location.longitude === undefined), {
  message: 'Latitude and longitude must be provided together.',
})

export const orderParamsSchema = z.object({ orderId: z.string().uuid() })

export const createOrderBodySchema = z.object({
  customerName: z.string().trim().min(2).max(160),
  pickup: locationSchema,
  dropoff: locationSchema,
  priority: orderPrioritySchema.default('normal'),
  estimatedDeliveryMinutes: z.coerce.number().int().min(1).max(1440).default(20),
  promisedDeliveryAt: z.string().datetime({ offset: true }).optional(),
}).strict()

export const updateOrderBodySchema = z.object({
  customerName: z.string().trim().min(2).max(160).optional(),
  pickup: locationSchema.optional(),
  dropoff: locationSchema.optional(),
  priority: orderPrioritySchema.optional(),
  estimatedDeliveryMinutes: z.coerce.number().int().min(1).max(1440).optional(),
  promisedDeliveryAt: z.string().datetime({ offset: true }).nullable().optional(),
  version: z.coerce.number().int().positive(),
}).strict().refine((input) => Object.keys(input).some((key) => key !== 'version'), 'Provide at least one order field to update.')

export const cancelOrderBodySchema = z.object({
  reason: z.string().trim().min(3).max(500),
  version: z.coerce.number().int().positive(),
}).strict()

export const transitionOrderBodySchema = z.object({
  status: z.enum(['in_transit', 'delivered']),
  note: z.string().trim().min(3).max(500).optional(),
  version: z.coerce.number().int().positive(),
  simulatedAt: z.string().datetime({ offset: true }).optional(),
  driverLocation: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    label: z.string().optional(),
  }).optional(),
}).strict()

export type TransitionOrderInput = z.infer<typeof transitionOrderBodySchema>

export const orderListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(160).optional(),
  status: orderStatusSchema.optional(),
  priority: orderPrioritySchema.optional(),
  sortBy: z.enum(['requestedAt', 'updatedAt', 'priority', 'status']).default('requestedAt'),
  sortOrder: sortOrderSchema.default('desc'),
}).strict()

export type CreateOrderInput = z.infer<typeof createOrderBodySchema>
export type UpdateOrderInput = z.infer<typeof updateOrderBodySchema>
export type OrderListQuery = z.infer<typeof orderListQuerySchema>
