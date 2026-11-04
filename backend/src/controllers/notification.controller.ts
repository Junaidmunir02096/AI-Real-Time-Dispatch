import type { RequestHandler } from 'express'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'
import { getNotificationPreferences, getNotifications, readAllNotifications, readNotification, saveNotificationPreference } from '../services/notification.service.js'
import { notificationListQuerySchema, notificationParamsSchema, notificationPreferenceBodySchema } from '../validators/notification.validators.js'

export const listNotifications: RequestHandler = async (request, response) => {
  sendSuccess(request, response, await getNotifications(getAuthenticationContext(request), notificationListQuerySchema.parse(request.query)))
}
export const markNotificationRead: RequestHandler = async (request, response) => {
  sendSuccess(request, response, await readNotification(getAuthenticationContext(request), notificationParamsSchema.parse(request.params).notificationId))
}
export const markAllNotificationsRead: RequestHandler = async (request, response) => {
  sendSuccess(request, response, await readAllNotifications(getAuthenticationContext(request)))
}
export const listNotificationPreferences: RequestHandler = async (request, response) => {
  sendSuccess(request, response, await getNotificationPreferences(getAuthenticationContext(request)))
}
export const saveNotificationPreferences: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const body = notificationPreferenceBodySchema.parse(request.body)
  sendSuccess(request, response, await saveNotificationPreference(context, body.type, body.enabled))
}
