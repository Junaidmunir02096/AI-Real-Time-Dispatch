import { X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { navigationItems, type NavigationItem } from '../../config/navigation'
import { Button } from '../ui/Button'

interface AppSidebarProps { isOpen: boolean; onClose: () => void }

function NavigationLink({ item, onNavigate }: { item: NavigationItem; onNavigate: () => void }) {
  const Icon = item.icon
  return <NavLink to={item.path} onClick={onNavigate} className={({ isActive }) => `flex h-11 items-center gap-4 rounded-control px-4 text-sm font-medium no-underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-light ${isActive ? 'bg-surface-sidebar-active text-white' : 'text-text-sidebar hover:bg-surface-sidebar-hover hover:text-white'}`}>
    <Icon size={15} aria-hidden="true" className="shrink-0" />{item.label}
  </NavLink>
}

export function AppSidebar({ isOpen, onClose }: AppSidebarProps) {
  const mainItems = navigationItems.filter((item) => item.placement === 'main')
  const footerItems = navigationItems.filter((item) => item.placement === 'footer')
  return <><div className={`fixed inset-0 z-30 bg-text-primary/40 transition-opacity md:hidden ${isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`} aria-hidden="true" onClick={onClose} /><aside className={`fixed inset-y-0 left-0 z-40 flex h-dvh max-h-dvh min-h-0 w-[248px] -translate-x-full flex-col overflow-hidden bg-surface-sidebar px-[14px] py-[27px] text-text-sidebar shadow-xl transition-transform duration-200 md:sticky md:top-0 md:shrink-0 md:translate-x-0 md:shadow-none ${isOpen ? 'translate-x-0' : ''}`} aria-label="Main navigation">
    <div className="flex shrink-0 items-center justify-between"><NavLink to="/dashboard" onClick={onClose} className="flex items-center gap-3 px-2 text-white no-underline"><span className="grid size-[39px] place-items-center rounded-[11px] bg-brand-primary text-[22px] font-bold">D</span><span className="text-[23px] font-bold tracking-tight">Dispatch<span className="text-brand-light">IQ</span></span></NavLink><Button variant="ghost" size="sm" className="size-9 !px-0 text-text-sidebar hover:text-white md:hidden" aria-label="Close navigation" onClick={onClose}><X size={18} /></Button></div>
    <p className="mb-[18px] mt-[27px] shrink-0 px-[13px] text-[10px] font-semibold text-text-sidebar-muted">CONTROL CENTER</p>
    <nav className="hide-scrollbar grid min-h-0 flex-1 content-start gap-[14px] overflow-y-auto overscroll-contain pr-1">{mainItems.map((item) => <NavigationLink item={item} onNavigate={onClose} key={item.path} />)}</nav>
    <div className="shrink-0 border-t border-border-sidebar bg-surface-sidebar px-2 pt-[10px]"><nav className="grid gap-2">{footerItems.map((item) => <NavigationLink item={item} onNavigate={onClose} key={item.path} />)}</nav><p className="mt-4 flex items-center gap-2 px-[5px] text-xs text-text-sidebar-status"><span className="size-[9px] rounded-full bg-status-online" />System operational</p></div>
  </aside></>
}
