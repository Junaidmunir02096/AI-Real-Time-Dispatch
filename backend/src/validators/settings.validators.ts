import { z } from 'zod'

export const companySettingsSchema = z.object({
  companyName: z.string().trim().min(1).max(160),
  supportEmail: z.string().trim().email().max(320),
  baseCity: z.string().trim().min(1).max(160),
}).strict()

export const dispatchPreferencesSchema = z.object({
  autoAssign: z.boolean(),
  defaultEtaMinutes: z.number().int().min(5).max(90),
  maxActiveOrders: z.number().int().min(1).max(20),
  serviceArea: z.string().trim().min(1).max(160),
}).strict()

export const notificationSettingsSchema = z.object({
  assignmentAlerts: z.boolean(),
  channel: z.enum(['in_app', 'email']),
  dailySummary: z.boolean(),
  newOrderAlerts: z.boolean(),
}).strict()

export type CompanySettingsInput = z.infer<typeof companySettingsSchema>
export type DispatchPreferencesInput = z.infer<typeof dispatchPreferencesSchema>
export type NotificationSettingsInput = z.infer<typeof notificationSettingsSchema>
