import type { DriverStatus } from '../../types/dispatch'
import { cn } from '../../lib/cn'

interface DriverStatusIndicatorProps {
  status: DriverStatus
  className?: string
  showLabel?: boolean
}

const statusPresentation: Record<DriverStatus, { dotClass: string; label: string }> = {
  available: { dotClass: 'bg-status-online', label: 'Available' },
  on_trip: { dotClass: 'bg-brand-primary', label: 'On trip' },
  offline: { dotClass: 'bg-text-placeholder', label: 'Offline' },
}

export function DriverStatusIndicator({ className, showLabel = true, status }: DriverStatusIndicatorProps) {
  const presentation = statusPresentation[status]
  return <span className={cn('inline-flex items-center gap-1.5 text-[11px] font-medium text-text-secondary', className)}><span className={cn('size-1.5 rounded-full', presentation.dotClass)} aria-hidden="true" />{showLabel && presentation.label}</span>
}
