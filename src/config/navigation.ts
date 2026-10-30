import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, BarChart3, Bot, FileUp, LayoutDashboard, LocateFixed, PanelTop, Route, Settings, ShieldAlert, Sparkles, UsersRound, WandSparkles } from 'lucide-react'

export interface NavigationItem {
  label: string
  path: string
  icon: LucideIcon
  placement: 'main' | 'footer'
}

export const navigationItems: readonly NavigationItem[] = [
  { label: 'Overview', path: '/dashboard', icon: LayoutDashboard, placement: 'main' },
  { label: 'Live Fleet', path: '/fleet', icon: LocateFixed, placement: 'main' },
  { label: 'Orders', path: '/orders', icon: PanelTop, placement: 'main' },
  { label: 'Dispatch Center', path: '/dispatch', icon: Sparkles, placement: 'main' },
  { label: 'Route Planning', path: '/routes', icon: Route, placement: 'main' },
  { label: 'Incident Center', path: '/incidents', icon: AlertTriangle, placement: 'main' },
  { label: 'Drivers', path: '/drivers', icon: UsersRound, placement: 'main' },
  { label: 'Analytics', path: '/analytics', icon: BarChart3, placement: 'main' },
  { label: 'Imports & Reports', path: '/imports-reports', icon: FileUp, placement: 'main' },
  { label: 'Automation Center', path: '/automations', icon: Bot, placement: 'main' },
  { label: 'At-Risk Deliveries', path: '/delay-risks', icon: ShieldAlert, placement: 'main' },
  { label: 'Operations Copilot', path: '/copilot', icon: WandSparkles, placement: 'main' },
  { label: 'Settings', path: '/settings', icon: Settings, placement: 'footer' },
]
