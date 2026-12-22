import { useState } from 'react'
import { Bell, LogOut, Menu, Search, X } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import type { UserRole } from '../../services/auth-service'
import { activeDataSource } from '../../services'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { StatusBadge } from '../ui/StatusBadge'

interface AppTopbarProps { onMenuToggle: () => void; onNotifications: () => void; unreadNotificationCount: number }

const roleLabels: Record<UserRole, string> = {
  ADMIN: 'Administrator',
  DISPATCHER: 'Dispatcher',
  DRIVER: 'Driver',
}

const initialsFor = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

export function AppTopbar({ onMenuToggle, onNotifications, unreadNotificationCount }: AppTopbarProps) {
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const { logout, user } = useAuth()
  const displayName = user?.displayName ?? 'Authorized user'
  const handleLogout = async () => { setIsLoggingOut(true); try { await logout() } finally { setIsLoggingOut(false) } }

  return (
    <header className={`relative flex items-center justify-between border-b border-border-subtle bg-surface-card px-4 transition-[height] sm:px-7 ${isMobileSearchOpen ? 'h-[130px] items-start pt-[19px] sm:h-[78px] sm:items-center sm:pt-0' : 'h-[78px]'}`}>
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" className="size-10 !px-0 md:hidden" aria-label="Open navigation" onClick={onMenuToggle}>
          <Menu size={19} />
        </Button>
        <div className="hidden w-[340px] sm:block">
          <Input density="compact" startAdornment={<Search size={17} aria-hidden="true" />} placeholder="Search orders, drivers..." aria-label="Search orders and drivers" />
        </div>
        <Button variant="ghost" size="sm" className="size-10 !px-0 sm:hidden" aria-label={isMobileSearchOpen ? 'Close search' : 'Open search'} aria-expanded={isMobileSearchOpen} onClick={() => setIsMobileSearchOpen((isOpen) => !isOpen)}>
          {isMobileSearchOpen ? <X size={18} /> : <Search size={17} />}
        </Button>
      </div>
      <div className="flex shrink-0 items-center gap-2.5 sm:gap-5">
        <StatusBadge tone={activeDataSource === 'rest' ? 'success' : 'neutral'} showDot className="hidden sm:inline-flex">
          {activeDataSource === 'rest' ? 'Live PostgreSQL' : 'Simulation Demo'}
        </StatusBadge>
        <div className="relative">
          <Button variant="ghost" size="sm" className="size-[38px] !rounded-control !bg-surface-canvas !px-0 text-brand-primary" aria-label={`Notifications${unreadNotificationCount > 0 ? `, ${unreadNotificationCount} unread` : ''}`} onClick={onNotifications}>
            <Bell size={16} />
            {unreadNotificationCount > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-status-danger px-1 text-[9px] font-bold leading-4 text-white">{unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}</span>}
          </Button>
        </div>
        <div className="flex items-center gap-3 text-left" aria-label={`${displayName} profile`}>
          <span className="grid size-[37px] place-items-center rounded-full bg-brand-soft text-xs font-bold text-text-primary">{initialsFor(displayName)}</span>
          <span className="hidden text-sm sm:block">
            <strong className="block max-w-32 truncate font-semibold text-text-primary">{displayName}</strong>
            <small className="block text-[11px] text-text-secondary">{user ? roleLabels[user.role] : 'Authenticated'}</small>
          </span>
        </div>
        <Button variant="ghost" size="sm" className="size-[38px] !px-0" aria-label="Sign out" title="Sign out" isLoading={isLoggingOut} onClick={() => void handleLogout()}>
          {!isLoggingOut && <LogOut size={16} aria-hidden="true" />}
        </Button>
      </div>
      {isMobileSearchOpen && (
        <div className="absolute inset-x-4 bottom-3 sm:hidden">
          <Input density="compact" autoFocus startAdornment={<Search size={16} aria-hidden="true" />} placeholder="Search orders, drivers..." aria-label="Search orders and drivers" />
        </div>
      )}
    </header>
  )
}
