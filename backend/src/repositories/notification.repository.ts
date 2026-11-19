import type { DatabaseClient } from '../database/prisma.js'
import { NotificationType } from '../generated/prisma/enums.js'
import type { Prisma } from '../generated/prisma/client.js'

export const notificationInclude = {
  recipient: { select: { id: true, displayName: true } },
} satisfies Prisma.NotificationInclude

export function listNotifications(database: DatabaseClient, userId: string, type?: NotificationType) {
  return database.notification.findMany({
    where: { recipientUserId: userId, ...(type ? { type } : {}) },
    include: notificationInclude,
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
}

export function countUnread(database: DatabaseClient, userId: string) {
  return database.notification.count({ where: { recipientUserId: userId, readAt: null } })
}

export function createNotification(database: DatabaseClient, data: Prisma.NotificationUncheckedCreateInput) {
  return database.notification.create({ data, include: notificationInclude })
}

export function markNotificationRead(database: DatabaseClient, userId: string, notificationId: string) {
  return database.notification.updateMany({ where: { id: notificationId, recipientUserId: userId, readAt: null }, data: { readAt: new Date() } })
}

export function markAllNotificationsRead(database: DatabaseClient, userId: string) {
  return database.notification.updateMany({ where: { recipientUserId: userId, readAt: null }, data: { readAt: new Date() } })
}

export function updatePreference(database: DatabaseClient, userId: string, organizationId: string, type: NotificationType, enabled: boolean) {
  return database.notificationPreference.upsert({
    where: { userId_type: { userId, type } },
    create: { userId, organizationId, type, enabled },
    update: { enabled },
  })
}

export function listPreferences(database: DatabaseClient, userId: string) {
  return database.notificationPreference.findMany({ where: { userId }, orderBy: { type: 'asc' } })
}
