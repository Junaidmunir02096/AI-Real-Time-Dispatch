import { useEffect, useState, type ReactNode } from 'react'
import { AppSidebar } from './AppSidebar'
import { AppTopbar } from './AppTopbar'
import { Modal } from '../ui/Modal'

export function AppLayout({ children }: { children: ReactNode }) {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
  useEffect(() => { if (!isNavigationOpen) return; const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsNavigationOpen(false) }; window.addEventListener('keydown', closeOnEscape); return () => window.removeEventListener('keydown', closeOnEscape) }, [isNavigationOpen])
  return <div className="flex min-h-screen overflow-x-clip bg-surface-canvas"><AppSidebar isOpen={isNavigationOpen} onClose={() => setIsNavigationOpen(false)} /><div className="min-w-0 flex-1"><AppTopbar onMenuToggle={() => setIsNavigationOpen(true)} onNotifications={() => setIsNotificationsOpen(true)} /><main className="mx-auto w-full max-w-[1192px] px-4 py-6 sm:px-[30px]">{children}</main></div><Modal title="Notifications" isOpen={isNotificationsOpen} onClose={() => setIsNotificationsOpen(false)}><p>You are all caught up. New operational alerts will appear here.</p></Modal></div>
}
