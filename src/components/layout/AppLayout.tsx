import { useEffect, useState, type ReactNode } from 'react'
import { AppSidebar } from './AppSidebar'
import { AppTopbar } from './AppTopbar'
import { Modal } from '../ui/Modal'
import { NotificationCenter } from '../notifications/NotificationCenter'
import { notificationService } from '../../services/notification-service'
import { subscribeToNotifications } from '../../services/notification-realtime'

export function AppLayout({ children }: { children: ReactNode }) {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0)
  useEffect(() => { if (!isNavigationOpen) return; const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsNavigationOpen(false) }; window.addEventListener('keydown', closeOnEscape); return () => window.removeEventListener('keydown', closeOnEscape) }, [isNavigationOpen])
  useEffect(() => { void notificationService.list().then((result) => setUnreadNotificationCount(result.unreadCount)).catch(() => undefined) }, [])
  useEffect(() => subscribeToNotifications((event) => setUnreadNotificationCount(event.unreadCount)), [])
  return <div className="flex min-h-screen overflow-x-clip bg-surface-canvas"><AppSidebar isOpen={isNavigationOpen} onClose={() => setIsNavigationOpen(false)} /><div className="min-w-0 flex-1"><AppTopbar onMenuToggle={() => setIsNavigationOpen(true)} onNotifications={() => setIsNotificationsOpen(true)} unreadNotificationCount={unreadNotificationCount} /><main className="mx-auto w-full max-w-[1192px] px-4 py-6 sm:px-[30px]">{children}</main></div><Modal title="Notifications" isOpen={isNotificationsOpen} onClose={() => setIsNotificationsOpen(false)}><NotificationCenter onUnreadCountChange={setUnreadNotificationCount} /></Modal></div>
}
