import { useCallback, useState } from 'react'
import { BellRing, Building2, Route, Save } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { InlineNotice } from '../components/ui/InlineNotice'
import { Input } from '../components/ui/Input'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { Switch } from '../components/ui/Switch'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import { useAuth } from '../auth/useAuth'
import type { CompanySettings, DispatchPreferences, NotificationSettings, WorkspaceSettings } from '../types/dispatch'

type SettingsTab = 'company' | 'dispatch' | 'notifications'

const tabs: readonly { id: SettingsTab; label: string; icon: typeof Building2 }[] = [
  { id: 'company', label: 'Company', icon: Building2 },
  { id: 'dispatch', label: 'Dispatch', icon: Route },
  { id: 'notifications', label: 'Notifications', icon: BellRing },
]

export function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('company')
  const [localSettings, setLocalSettings] = useState<WorkspaceSettings | null>(null)
  const [companyErrors, setCompanyErrors] = useState<Partial<Record<keyof CompanySettings, string>>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const { csrfToken } = useAuth()
  const loadSettings = useCallback(() => appServices.settings.get(), [])
  const settingsResource = useServiceResource('workspace-settings', loadSettings)
  const settings = localSettings ?? settingsResource.data

  if (settingsResource.loading) return <PageLoadingSkeleton rows={1} />
  if (settingsResource.error) return <ErrorState message={settingsResource.error.message} />
  if (!settings) return <EmptyState title="Settings unavailable" description="The mock settings service returned no workspace configuration." />

  const updateCompany = (patch: Partial<CompanySettings>) => setLocalSettings((current) => ({ ...(current ?? settings), company: { ...(current ?? settings).company, ...patch } }))
  const updateDispatch = (patch: Partial<DispatchPreferences>) => setLocalSettings((current) => ({ ...(current ?? settings), dispatch: { ...(current ?? settings).dispatch, ...patch } }))
  const updateNotifications = (patch: Partial<NotificationSettings>) => setLocalSettings((current) => ({ ...(current ?? settings), notifications: { ...(current ?? settings).notifications, ...patch } }))
  const saveCompany = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors: Partial<Record<keyof CompanySettings, string>> = {}
    if (!settings.company.companyName.trim()) errors.companyName = 'Enter a company name.'
    if (!settings.company.supportEmail.includes('@')) errors.supportEmail = 'Enter a valid support email.'
    if (Object.keys(errors).length) { setCompanyErrors(errors); return }
    if (!csrfToken) { setSaveError('Your session is not ready for this change. Please sign in again.'); return }
    setSaving(true); setSaveError(null)
    try { const saved = await appServices.settings.saveCompany(settings.company, csrfToken); setLocalSettings((current) => ({ ...(current ?? settings), company: saved })); setNotice('Company information saved.') }
    catch (error) { setSaveError(error instanceof Error ? error.message : 'Company information could not be saved.') }
    finally { setSaving(false) }
  }
  const saveDispatch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!csrfToken) { setSaveError('Your session is not ready for this change. Please sign in again.'); return }
    setSaving(true); setSaveError(null)
    try { const saved = await appServices.settings.saveDispatch(settings.dispatch, csrfToken); setLocalSettings((current) => ({ ...(current ?? settings), dispatch: saved })); setNotice('Dispatch preferences saved.') }
    catch (error) { setSaveError(error instanceof Error ? error.message : 'Dispatch preferences could not be saved.') }
    finally { setSaving(false) }
  }
  const saveNotifications = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!csrfToken) { setSaveError('Your session is not ready for this change. Please sign in again.'); return }
    setSaving(true); setSaveError(null)
    try { const saved = await appServices.settings.saveNotifications(settings.notifications, csrfToken); setLocalSettings((current) => ({ ...(current ?? settings), notifications: saved })); setNotice('Notification preferences saved.') }
    catch (error) { setSaveError(error instanceof Error ? error.message : 'Notification preferences could not be saved.') }
    finally { setSaving(false) }
  }

  return <section aria-labelledby="settings-title">
    <header className="min-h-[84px]">
      <h1 id="settings-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Settings</h1>
      <p className="mt-2 text-[13px] text-text-secondary">Manage company, dispatch, and notification preferences for this demo workspace.</p>
    </header>
    {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}
    {saveError && <InlineNotice tone="danger" onDismiss={() => setSaveError(null)}>{saveError}</InlineNotice>}
    <div className="grid gap-[18px] xl:grid-cols-[235px_minmax(0,1fr)]">
      <Card className="h-fit" padding="sm">
        <nav className="grid gap-1" aria-label="Settings sections">
          {tabs.map((item) => {
            const Icon = item.icon
            return <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`flex h-11 items-center gap-3 rounded-control px-3 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${tab === item.id ? 'bg-brand-soft text-brand-primary' : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'}`}><Icon size={16} aria-hidden="true" />{item.label}</button>
          })}
        </nav>
      </Card>
      <Card padding="lg">
        {tab === 'company' && <form onSubmit={saveCompany}>
          <header><h2 className="text-[20px] font-bold text-text-primary">Company information</h2><p className="mt-1 text-sm text-text-secondary">Shown across this simulated operations workspace.</p></header>
          <div className="mt-6 grid max-w-xl gap-5">
            <Input label="Company name" value={settings.company.companyName} error={companyErrors.companyName} onChange={(event) => { updateCompany({ companyName: event.target.value }); setCompanyErrors((current) => ({ ...current, companyName: undefined })) }} />
            <Input label="Support email" type="email" value={settings.company.supportEmail} error={companyErrors.supportEmail} onChange={(event) => { updateCompany({ supportEmail: event.target.value }); setCompanyErrors((current) => ({ ...current, supportEmail: undefined })) }} />
            <Input label="Base city" value={settings.company.baseCity} onChange={(event) => updateCompany({ baseCity: event.target.value })} />
          </div>
          <Button type="submit" className="mt-7" isLoading={saving}><Save size={16} aria-hidden="true" />Save company info</Button>
        </form>}
        {tab === 'dispatch' && <form onSubmit={saveDispatch}>
          <header><h2 className="text-[20px] font-bold text-text-primary">Dispatch preferences</h2><p className="mt-1 text-sm text-text-secondary">These controls affect only local demo behavior.</p></header>
          <div className="mt-6 max-w-xl divide-y divide-border-default rounded-card border border-border-default">
            <div className="flex items-center justify-between gap-5 p-4"><div><h3 className="text-sm font-semibold text-text-primary">Automatic assignment</h3><p className="mt-1 text-xs text-text-secondary">Allow the demo to preselect a recommended driver.</p></div><Switch label="Toggle automatic assignment" checked={settings.dispatch.autoAssign} onCheckedChange={(autoAssign) => updateDispatch({ autoAssign })} /></div>
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium text-text-primary" htmlFor="max-active-orders">Maximum active orders<select id="max-active-orders" value={settings.dispatch.maxActiveOrders} onChange={(event) => updateDispatch({ maxActiveOrders: Number(event.target.value) })} className="h-11 rounded-control border border-border-default bg-surface-card px-3.5 text-sm font-normal outline-none focus:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary"><option value="1">1 order per driver</option><option value="2">2 orders per driver</option><option value="3">3 orders per driver</option><option value="4">4 orders per driver</option></select></label>
              <Input label="Target delivery ETA (minutes)" type="number" min="5" max="90" value={settings.dispatch.defaultEtaMinutes} onChange={(event) => updateDispatch({ defaultEtaMinutes: Number(event.target.value) || 0 })} />
            </div>
            <div className="p-4"><Input label="Service area label" value={settings.dispatch.serviceArea} onChange={(event) => updateDispatch({ serviceArea: event.target.value })} /></div>
          </div>
          <Button type="submit" className="mt-7" isLoading={saving}><Save size={16} aria-hidden="true" />Save dispatch preferences</Button>
        </form>}
        {tab === 'notifications' && <form onSubmit={saveNotifications}>
          <header><h2 className="text-[20px] font-bold text-text-primary">Notification settings</h2><p className="mt-1 text-sm text-text-secondary">Choose which mock workspace events should surface in the UI.</p></header>
          <div className="mt-6 max-w-xl divide-y divide-border-default rounded-card border border-border-default">
            <div className="flex items-center justify-between gap-5 p-4"><div><h3 className="text-sm font-semibold text-text-primary">New order alerts</h3><p className="mt-1 text-xs text-text-secondary">Show a notification when a simulated order is created.</p></div><Switch label="Toggle new order alerts" checked={settings.notifications.newOrderAlerts} onCheckedChange={(newOrderAlerts) => updateNotifications({ newOrderAlerts })} /></div>
            <div className="flex items-center justify-between gap-5 p-4"><div><h3 className="text-sm font-semibold text-text-primary">Assignment alerts</h3><p className="mt-1 text-xs text-text-secondary">Show a notification after a mock driver assignment.</p></div><Switch label="Toggle assignment alerts" checked={settings.notifications.assignmentAlerts} onCheckedChange={(assignmentAlerts) => updateNotifications({ assignmentAlerts })} /></div>
            <div className="flex items-center justify-between gap-5 p-4"><div><h3 className="text-sm font-semibold text-text-primary">Daily summary</h3><p className="mt-1 text-xs text-text-secondary">Include a simulated daily performance digest.</p></div><Switch label="Toggle daily summary" checked={settings.notifications.dailySummary} onCheckedChange={(dailySummary) => updateNotifications({ dailySummary })} /></div>
            <label className="grid gap-1.5 p-4 text-sm font-medium text-text-primary" htmlFor="notification-channel">Preferred channel<select id="notification-channel" value={settings.notifications.channel} onChange={(event) => updateNotifications({ channel: event.target.value as NotificationSettings['channel'] })} className="h-11 rounded-control border border-border-default bg-surface-card px-3.5 text-sm font-normal outline-none focus:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary"><option value="in_app">In-app notifications</option><option value="email">Email digest (simulated)</option></select></label>
          </div>
          <Button type="submit" className="mt-7" isLoading={saving}><Save size={16} aria-hidden="true" />Save notification settings</Button>
        </form>}
      </Card>
    </div>
  </section>
}
