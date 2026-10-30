import { z } from 'zod'

const notificationTypes = ['order_assigned', 'assignment_accepted', 'assignment_rejected', 'delivery_delay', 'driver_offline', 'delivery_completed', 'incident_escalated'] as const

export const notificationListQuerySchema = z.object({ type: z.enum(notificationTypes).optional() })
export const notificationParamsSchema = z.object({ notificationId: z.string().uuid() })
export const notificationPreferenceBodySchema = z.object({ type: z.enum(notificationTypes), enabled: z.boolean() })
export type NotificationListInput = z.infer<typeof notificationListQuerySchema>
