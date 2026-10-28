import type { CompanySettings, DispatchPreferences, NotificationSettings, WorkspaceSettings } from '../types/dispatch'

export const initialCompanySettings: CompanySettings = { companyName: 'DispatchIQ Logistics', supportEmail: 'ops@dispatchiq.demo', baseCity: 'Bahawalpur, Pakistan' }
export const initialDispatchPreferences: DispatchPreferences = { autoAssign: false, maxActiveOrders: 3, defaultEtaMinutes: 18, serviceArea: 'Bahawalpur urban zone' }
export const initialNotificationSettings: NotificationSettings = { newOrderAlerts: true, assignmentAlerts: true, dailySummary: false, channel: 'in_app' }
export const initialWorkspaceSettings: WorkspaceSettings = { company: initialCompanySettings, dispatch: initialDispatchPreferences, notifications: initialNotificationSettings }
