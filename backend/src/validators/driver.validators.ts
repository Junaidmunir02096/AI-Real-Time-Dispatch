import { z } from 'zod'
import { paginationQuerySchema, sortOrderSchema } from './common.validators.js'

export const driverStatusSchema = z.enum(['available', 'on_trip', 'offline'])

export const driverParamsSchema = z.object({ driverId: z.string().uuid() })

export const createDriverBodySchema = z.object({
  email: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
  name: z.string().trim().min(2).max(160),
  status: driverStatusSchema.exclude(['on_trip']).default('available'),
  vehicleLabel: z.string().trim().min(2).max(80),
  vehicleType: z.string().trim().min(2).max(120),
  capacity: z.coerce.number().int().min(1).max(100),
}).strict()

export const updateDriverBodySchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  vehicleLabel: z.string().trim().min(2).max(80).optional(),
  vehicleType: z.string().trim().min(2).max(120).optional(),
  capacity: z.coerce.number().int().min(1).max(100).optional(),
  version: z.coerce.number().int().positive(),
}).strict().refine((input) => Object.keys(input).some((key) => key !== 'version'), 'Provide at least one driver field to update.')

export const driverActivationBodySchema = z.object({
  version: z.coerce.number().int().positive(),
}).strict()

export const driverListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(160).optional(),
  status: driverStatusSchema.optional(),
  active: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  sortBy: z.enum(['name', 'status', 'createdAt']).default('name'),
  sortOrder: sortOrderSchema,
}).strict()

export const driverOrdersQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['unassigned', 'assigned', 'in_transit', 'delivered', 'cancelled']).optional(),
  sortOrder: sortOrderSchema.default('desc'),
}).strict()

export type CreateDriverInput = z.infer<typeof createDriverBodySchema>
export type UpdateDriverInput = z.infer<typeof updateDriverBodySchema>
export type DriverListQuery = z.infer<typeof driverListQuerySchema>
export type DriverOrdersQuery = z.infer<typeof driverOrdersQuerySchema>
