import type { RequestHandler } from 'express'
import { getWorkspaceSettings, saveCompanySettings, saveDispatchSettings, saveNotificationSettings } from '../services/settings.service.js'
import { companySettingsSchema, dispatchPreferencesSchema, notificationSettingsSchema } from '../validators/settings.validators.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'

export const listSettings: RequestHandler = async (request, response) => sendSuccess(request, response, await getWorkspaceSettings(getAuthenticationContext(request)))
export const updateCompanySettings: RequestHandler = async (request, response) => sendSuccess(request, response, await saveCompanySettings(getAuthenticationContext(request), companySettingsSchema.parse(request.body), request.requestId))
export const updateDispatchSettings: RequestHandler = async (request, response) => sendSuccess(request, response, await saveDispatchSettings(getAuthenticationContext(request), dispatchPreferencesSchema.parse(request.body), request.requestId))
export const updateNotificationSettings: RequestHandler = async (request, response) => sendSuccess(request, response, await saveNotificationSettings(getAuthenticationContext(request), notificationSettingsSchema.parse(request.body), request.requestId))
