import { prisma } from '../database/prisma.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { CompanySettingsInput, DispatchPreferencesInput, NotificationSettingsInput } from '../validators/settings.validators.js'

const defaultDispatchPreferences: DispatchPreferencesInput = { autoAssign: false, defaultEtaMinutes: 30, maxActiveOrders: 3, serviceArea: 'Lahore metropolitan area' }
const defaultNotificationSettings: NotificationSettingsInput = { assignmentAlerts: true, channel: 'in_app', dailySummary: true, newOrderAlerts: true }

const parseDispatchPreferences = (value: unknown): DispatchPreferencesInput => {
  const parsed = defaultDispatchPreferences
  if (!value || typeof value !== 'object') return parsed
  const candidate = value as Partial<DispatchPreferencesInput>
  return {
    autoAssign: typeof candidate.autoAssign === 'boolean' ? candidate.autoAssign : parsed.autoAssign,
    defaultEtaMinutes: typeof candidate.defaultEtaMinutes === 'number' ? candidate.defaultEtaMinutes : parsed.defaultEtaMinutes,
    maxActiveOrders: typeof candidate.maxActiveOrders === 'number' ? candidate.maxActiveOrders : parsed.maxActiveOrders,
    serviceArea: typeof candidate.serviceArea === 'string' ? candidate.serviceArea : parsed.serviceArea,
  }
}

const parseNotificationSettings = (value: unknown): NotificationSettingsInput => {
  const parsed = defaultNotificationSettings
  if (!value || typeof value !== 'object') return parsed
  const candidate = value as Partial<NotificationSettingsInput>
  return {
    assignmentAlerts: typeof candidate.assignmentAlerts === 'boolean' ? candidate.assignmentAlerts : parsed.assignmentAlerts,
    channel: candidate.channel === 'email' ? 'email' : parsed.channel,
    dailySummary: typeof candidate.dailySummary === 'boolean' ? candidate.dailySummary : parsed.dailySummary,
    newOrderAlerts: typeof candidate.newOrderAlerts === 'boolean' ? candidate.newOrderAlerts : parsed.newOrderAlerts,
  }
}

const toSettingsDto = (organization: { name: string; supportEmail: string | null; baseCity: string | null; dispatchPreferences: unknown; notificationSettings: unknown }) => ({
  company: { companyName: organization.name, supportEmail: organization.supportEmail ?? '', baseCity: organization.baseCity ?? '' },
  dispatch: parseDispatchPreferences(organization.dispatchPreferences),
  notifications: parseNotificationSettings(organization.notificationSettings),
})

export async function getWorkspaceSettings(context: AuthenticationContext) {
  const organization = await prisma.organization.findUniqueOrThrow({ where: { id: context.user.organization.id }, select: { name: true, supportEmail: true, baseCity: true, dispatchPreferences: true, notificationSettings: true } })
  return toSettingsDto(organization)
}

export async function saveCompanySettings(context: AuthenticationContext, input: CompanySettingsInput, requestId: string) {
  const organization = await prisma.organization.update({ where: { id: context.user.organization.id }, data: { name: input.companyName, supportEmail: input.supportEmail, baseCity: input.baseCity }, select: { name: true, supportEmail: true, baseCity: true, dispatchPreferences: true, notificationSettings: true } })
  await createAuditLog(prisma, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'settings.company.updated', entityType: 'organization', entityId: context.user.organization.id, requestId, details: {} })
  return toSettingsDto(organization).company
}

export async function saveDispatchSettings(context: AuthenticationContext, input: DispatchPreferencesInput, requestId: string) {
  const organization = await prisma.organization.update({ where: { id: context.user.organization.id }, data: { dispatchPreferences: input }, select: { name: true, supportEmail: true, baseCity: true, dispatchPreferences: true, notificationSettings: true } })
  await createAuditLog(prisma, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'settings.dispatch.updated', entityType: 'organization', entityId: context.user.organization.id, requestId, details: {} })
  return toSettingsDto(organization).dispatch
}

export async function saveNotificationSettings(context: AuthenticationContext, input: NotificationSettingsInput, requestId: string) {
  const organization = await prisma.organization.update({ where: { id: context.user.organization.id }, data: { notificationSettings: input }, select: { name: true, supportEmail: true, baseCity: true, dispatchPreferences: true, notificationSettings: true } })
  await createAuditLog(prisma, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'settings.notifications.updated', entityType: 'organization', entityId: context.user.organization.id, requestId, details: {} })
  return toSettingsDto(organization).notifications
}
