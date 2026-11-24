import { NotificationType, UserRole } from '../generated/prisma/enums.js'
import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { createNotification, countUnread, listNotifications, listPreferences, markAllNotificationsRead, markNotificationRead, updatePreference } from '../repositories/notification.repository.js'
import { broadcastNotification } from '../realtime/realtime-server.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { NotificationListInput } from '../validators/notification.validators.js'
import { hasPrismaErrorCode } from '../utils/prisma-error.js'

const typeMap: Record<string, NotificationType> = {
  order_assigned: NotificationType.ORDER_ASSIGNED,
  assignment_accepted: NotificationType.ASSIGNMENT_ACCEPTED,
  assignment_rejected: NotificationType.ASSIGNMENT_REJECTED,
  delivery_delay: NotificationType.DELIVERY_DELAY,
  driver_offline: NotificationType.DRIVER_OFFLINE,
  delivery_completed: NotificationType.DELIVERY_COMPLETED,
  incident_escalated: NotificationType.INCIDENT_ESCALATED,
}

const toDto = (notification: Awaited<ReturnType<typeof listNotifications>>[number]) => ({
  id: notification.id,
  type: notification.type.toLowerCase(),
  title: notification.title,
  message: notification.message,
  resourceType: notification.resourceType,
  resourceId: notification.resourceId,
  readAt: notification.readAt?.toISOString() ?? null,
  createdAt: notification.createdAt.toISOString(),
})

export async function getNotifications(context: AuthenticationContext, input: NotificationListInput) {
  const notifications = await listNotifications(prisma, context.user.id, input.type ? typeMap[input.type] : undefined)
  return { notifications: notifications.map(toDto), unreadCount: await countUnread(prisma, context.user.id) }
}

export async function readNotification(context: AuthenticationContext, notificationId: string) {
  const result = await markNotificationRead(prisma, context.user.id, notificationId)
  if (result.count !== 1) throw new AppError({ code: 'NOTIFICATION_NOT_FOUND', message: 'Notification was not found.', statusCode: 404 })
  return getNotifications(context, {})
}

export async function readAllNotifications(context: AuthenticationContext) {
  await markAllNotificationsRead(prisma, context.user.id)
  return getNotifications(context, {})
}

export async function getNotificationPreferences(context: AuthenticationContext) {
  const stored = await listPreferences(prisma, context.user.id)
  return Object.values(NotificationType).map((type) => ({ type: type.toLowerCase(), enabled: stored.find((item) => item.type === type)?.enabled ?? true }))
}

export async function saveNotificationPreference(context: AuthenticationContext, type: string, enabled: boolean) {
  const mappedType = typeMap[type]
  if (!mappedType) throw new AppError({ code: 'NOTIFICATION_TYPE_INVALID', message: 'Notification type is invalid.', statusCode: 400 })
  await updatePreference(prisma, context.user.id, context.user.organization.id, mappedType, enabled)
  return getNotificationPreferences(context)
}

export interface NotificationCommand {
  dedupeKey: string
  message: string
  organizationId: string
  recipientUserId: string
  resourceId?: string
  resourceType?: string
  title: string
  type: NotificationType
}

export async function createAndPublishNotification(command: NotificationCommand) {
  const preference = await prisma.notificationPreference.findUnique({ where: { userId_type: { userId: command.recipientUserId, type: command.type } } })
  if (preference?.enabled === false) return null
  try {
    const notification = await createNotification(prisma, {
      organizationId: command.organizationId,
      recipientUserId: command.recipientUserId,
      type: command.type,
      title: command.title,
      message: command.message,
      dedupeKey: command.dedupeKey,
      ...(command.resourceId ? { resourceId: command.resourceId } : {}),
      ...(command.resourceType ? { resourceType: command.resourceType } : {}),
    })
    const dto = toDto(notification)
    broadcastNotification(command.recipientUserId, { ...dto, unreadCount: await countUnread(prisma, command.recipientUserId) })
    return dto
  } catch (error) {
    if (hasPrismaErrorCode(error, 'P2002')) return null
    throw error
  }

}

export async function notifyOrganizationRoles(command: Omit<NotificationCommand, 'recipientUserId'>, roles: readonly UserRole[]) {
  const users = await prisma.user.findMany({ where: { organizationId: command.organizationId, isActive: true, role: { in: [...roles] } }, select: { id: true } })
  return Promise.all(users.map((user) => createAndPublishNotification({ ...command, recipientUserId: user.id })))
}

export { NotificationType }
