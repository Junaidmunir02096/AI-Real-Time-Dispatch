import { browserApiRequest, isRecord } from './browser-api'
import type { AppNotification, NotificationType } from '../types/dispatch'

const parseNotification = (value: unknown): AppNotification => {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.type !== 'string' || typeof value.title !== 'string' || typeof value.message !== 'string' || typeof value.createdAt !== 'string') {
    throw new Error('Invalid notification response.')
  }
  return {
    id: value.id,
    type: value.type as NotificationType,
    title: value.title,
    message: value.message,
    resourceType: typeof value.resourceType === 'string' ? value.resourceType : null,
    resourceId: typeof value.resourceId === 'string' ? value.resourceId : null,
    readAt: typeof value.readAt === 'string' ? value.readAt : null,
    createdAt: value.createdAt,
  }
}

const parseList = (value: unknown) => {
  if (!isRecord(value) || !Array.isArray(value.notifications) || typeof value.unreadCount !== 'number') throw new Error('Invalid notification list response.')
  return { notifications: value.notifications.map(parseNotification), unreadCount: value.unreadCount }
}

export const notificationService = {
  async list(type?: NotificationType) {
    const suffix = type ? `?type=${encodeURIComponent(type)}` : ''
    return parseList(await browserApiRequest(`/notifications${suffix}`))
  },
  async markRead(notificationId: string, csrfToken: string) {
    return parseList(await browserApiRequest(`/notifications/${notificationId}/read`, { method: 'POST' }, csrfToken))
  },
  async markAllRead(csrfToken: string) {
    return parseList(await browserApiRequest('/notifications/read-all', { method: 'POST' }, csrfToken))
  },
  async getPreferences() {
    const raw = await browserApiRequest('/notifications/preferences')
    if (!Array.isArray(raw)) throw new Error('Invalid notification preferences response.')
    return raw.filter(isRecord).flatMap((preference) => typeof preference.type === 'string' && typeof preference.enabled === 'boolean' ? [{ type: preference.type as NotificationType, enabled: preference.enabled }] : [])
  },
  async savePreference(type: NotificationType, enabled: boolean, csrfToken: string) {
    const raw = await browserApiRequest('/notifications/preferences', { method: 'PATCH', body: JSON.stringify({ type, enabled }) }, csrfToken)
    if (!Array.isArray(raw)) throw new Error('Invalid notification preferences response.')
    return raw.filter(isRecord).flatMap((preference) => typeof preference.type === 'string' && typeof preference.enabled === 'boolean' ? [{ type: preference.type as NotificationType, enabled: preference.enabled }] : [])
  },
}
