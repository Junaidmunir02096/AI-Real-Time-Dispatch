import { Bell, Check, Filter, LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { notificationService } from '../../services/notification-service'
import { useAuth } from '../../auth/useAuth'
import type { AppNotification, NotificationType } from '../../types/dispatch'
import { Button } from '../ui/Button'
import { InlineNotice } from '../ui/InlineNotice'

const typeLabels: Record<NotificationType, string> = {
  order_assigned: 'Assignments',
  assignment_accepted: 'Assignments',
  assignment_rejected: 'Assignments',
  delivery_delay: 'Delays',
  driver_offline: 'Driver status',
  delivery_completed: 'Deliveries',
  incident_escalated: 'Incidents',
}

const formatTime = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))

export function NotificationCenter({ onUnreadCountChange }: { onUnreadCountChange?: (count: number) => void }) {
  const [notifications, setNotifications] = useState<readonly AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [filter, setFilter] = useState<NotificationType | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preferences, setPreferences] = useState<readonly { type: NotificationType; enabled: boolean }[]>([])
  const { csrfToken } = useAuth()
  const load = useCallback(async (nextFilter: NotificationType | 'all' = filter) => {
    setLoading(true)
    try {
      const [result, savedPreferences] = await Promise.all([notificationService.list(nextFilter === 'all' ? undefined : nextFilter), notificationService.getPreferences()])
      setNotifications(result.notifications)
      setUnreadCount(result.unreadCount)
      setPreferences(savedPreferences)
      onUnreadCountChange?.(result.unreadCount)
      setError(null)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Notifications could not be loaded.') } finally { setLoading(false) }
  }, [filter, onUnreadCountChange])
  useEffect(() => { void (async () => { await load() })() }, [load])
  const markRead = async (notification: AppNotification) => {
    if (notification.readAt) return
    setPendingId(notification.id)
    try {
      if (!csrfToken) throw new Error('Your session security token is missing. Please sign in again.')
      const result = await notificationService.markRead(notification.id, csrfToken)
      setNotifications(result.notifications)
      setUnreadCount(result.unreadCount)
      onUnreadCountChange?.(result.unreadCount)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Notification could not be marked as read.') } finally { setPendingId(null) }
  }
  const markAllRead = async () => {
    setIsMarkingAllRead(true)
    try {
      if (!csrfToken) throw new Error('Your session security token is missing. Please sign in again.')
      const result = await notificationService.markAllRead(csrfToken)
      setNotifications(result.notifications)
      setUnreadCount(result.unreadCount)
      onUnreadCountChange?.(result.unreadCount)
      setError(null)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Notifications could not be marked as read.') } finally { setIsMarkingAllRead(false) }
  }
  const setFilterAndReload = (value: NotificationType | 'all') => { setFilter(value); void load(value) }
  const updatePreference = async (type: NotificationType, enabled: boolean) => {
    try {
      if (!csrfToken) throw new Error('Your session security token is missing. Please sign in again.')
      setPreferences(await notificationService.savePreference(type, enabled, csrfToken))
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Notification preference could not be saved.') }
  }
  return <section aria-label="Notification center">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><Bell size={17} className="shrink-0 text-brand-primary" aria-hidden="true" /><p className="font-semibold text-text-primary">Operational notifications</p>{unreadCount > 0 && <span className="shrink-0 rounded-full bg-brand-primary px-2 py-0.5 text-[10px] font-bold text-white">{unreadCount} unread</span>}</div><div className="flex flex-wrap items-center gap-2"><label className="flex items-center gap-1.5 text-xs text-text-secondary"><Filter size={13} aria-hidden="true" /><span className="sr-only">Filter notifications</span><select className="rounded-control border border-border-default bg-surface-card px-2 py-1.5 text-xs" value={filter} onChange={(event) => setFilterAndReload(event.target.value as NotificationType | 'all')}><option value="all">All types</option><option value="order_assigned">Assignments</option><option value="delivery_delay">Delays</option><option value="driver_offline">Driver status</option><option value="delivery_completed">Deliveries</option><option value="incident_escalated">Incidents</option></select></label>{unreadCount > 0 && <Button variant="secondary" size="sm" className="whitespace-nowrap !px-2.5" isLoading={isMarkingAllRead} onClick={() => void markAllRead()}>Mark all as read</Button>}</div></div>
    {error && <div className="mt-3"><InlineNotice onDismiss={() => setError(null)}>{error}</InlineNotice></div>}
    <details className="mt-4 rounded-control border border-border-subtle px-3 py-2"><summary className="cursor-pointer text-xs font-semibold text-text-primary">Notification preferences</summary><div className="mt-2 grid gap-2 sm:grid-cols-2">{preferences.map((preference) => <label key={preference.type} className="flex items-center gap-2 text-xs text-text-secondary"><input type="checkbox" checked={preference.enabled} onChange={(event) => void updatePreference(preference.type, event.target.checked)} />{typeLabels[preference.type]}</label>)}</div></details>
    {loading ? <div className="flex items-center justify-center py-10 text-sm text-text-secondary"><LoaderCircle className="mr-2 animate-spin" size={17} aria-hidden="true" />Loading notifications…</div> : notifications.length === 0 ? <div className="py-10 text-center"><Bell className="mx-auto text-text-tertiary" size={28} aria-hidden="true" /><p className="mt-3 font-semibold text-text-primary">You are all caught up</p><p className="mt-1 text-xs text-text-secondary">New operational events will appear here.</p></div> : <ul className="mt-4 divide-y divide-border-subtle">{notifications.map((notification) => <li key={notification.id} className={`py-3 first:pt-0 ${notification.readAt ? '' : 'border-l-2 border-brand-primary pl-3'}`}><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-text-primary">{notification.title}</p><p className="mt-1 text-xs leading-5 text-text-secondary">{notification.message}</p><p className="mt-1 text-[11px] text-text-tertiary">{typeLabels[notification.type]} · {formatTime(notification.createdAt)}</p></div>{!notification.readAt && <Button variant="ghost" size="sm" className="shrink-0 !px-2" aria-label={`Mark ${notification.title} as read`} title="Mark as read" isLoading={pendingId === notification.id} onClick={() => void markRead(notification)}>{pendingId !== notification.id && <Check size={15} aria-hidden="true" />}</Button>}</div></li>)}</ul>}
  </section>
}
