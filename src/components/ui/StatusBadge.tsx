import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type StatusTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral'
interface StatusBadgeProps { children: ReactNode; tone?: StatusTone; showDot?: boolean; className?: string }

const tones: Record<StatusTone, string> = {
  success: 'bg-status-success-surface text-status-success', info: 'bg-status-info-surface text-status-info', warning: 'bg-status-warning-surface text-status-warning', danger: 'bg-status-danger-surface text-status-danger', neutral: 'bg-surface-muted text-text-secondary',
}
const dots: Record<StatusTone, string> = { success: 'bg-status-online', info: 'bg-brand-primary', warning: 'bg-status-warning', danger: 'bg-status-danger', neutral: 'bg-text-secondary' }

export function StatusBadge({ children, className, showDot = false, tone = 'neutral' }: StatusBadgeProps) {
  return <span className={cn('inline-flex min-h-7 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[11px] font-semibold', tones[tone], className)}>{showDot && <span className={cn('size-1.5 shrink-0 rounded-full', dots[tone])} />}{children}</span>
}
