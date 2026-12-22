import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface InlineNoticeProps {
  children: ReactNode
  onDismiss?: () => void
  tone?: 'success' | 'info' | 'danger' | 'warning'
}

const toneStyles = {
  success: 'border-status-success/20 bg-status-success-surface text-status-success',
  info: 'border-brand-primary/15 bg-brand-soft text-status-info',
  danger: 'border-status-danger/20 bg-status-danger-surface text-status-danger',
  warning: 'border-status-warning/20 bg-status-warning-surface text-status-warning',
}

export function InlineNotice({ children, onDismiss, tone = 'success' }: InlineNoticeProps) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'danger' || tone === 'warning' ? AlertCircle : Info
  return <div className={cn('mb-4 flex items-center gap-2.5 rounded-control border px-3.5 py-2.5 text-xs font-medium', toneStyles[tone])} role="status"><Icon size={16} aria-hidden="true" /><span className="min-w-0 flex-1">{children}</span>{onDismiss && <button type="button" className="grid size-7 shrink-0 place-items-center rounded-md transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current" aria-label="Dismiss notification" onClick={onDismiss}><X size={15} aria-hidden="true" /></button>}</div>
}
