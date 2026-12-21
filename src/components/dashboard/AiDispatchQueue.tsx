import { ArrowRight, ArrowUpRight, Navigation } from 'lucide-react'
import type { DashboardDispatchRecommendation } from '../../types/dispatch'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { StatusBadge } from '../ui/StatusBadge'
import { DriverStatusIndicator } from './DriverStatusIndicator'

interface AiDispatchQueueProps {
  isApproved: boolean
  isLive?: boolean
  onReview: () => void
  recommendation: DashboardDispatchRecommendation
}

const priorityTones = {
  urgent: 'danger',
  high: 'warning',
  normal: 'info',
} as const

export function AiDispatchQueue({ isApproved, isLive = false, onReview, recommendation }: AiDispatchQueueProps) {
  const orderLabel = recommendation.referenceCode ?? recommendation.orderId
  return <Card className="min-h-[402px]" padding="md"><header><h2 className="text-[18px] font-bold leading-tight text-text-primary">AI Dispatch Queue</h2><p className="mt-1 text-xs text-text-secondary">Smart recommendations for new orders</p></header><div className="mt-[21px] rounded-control bg-surface-info p-3.5"><StatusBadge tone={priorityTones[recommendation.priority]} className="!min-h-5 !px-2 !text-[9px]">{recommendation.priority.toUpperCase()} PRIORITY</StatusBadge><p className="mt-2 text-sm font-bold text-text-primary">Order #{orderLabel}</p><p className="mt-1 flex items-center gap-1 text-[11px] text-text-secondary"><span>{recommendation.pickupLabel}</span><ArrowRight size={12} className="text-text-placeholder" aria-hidden="true" /><span>{recommendation.dropoffLabel}</span></p></div><div className="mt-3 rounded-control bg-status-success-surface p-3.5"><div className="flex items-center justify-between gap-3"><span className="text-[9px] font-bold tracking-wide text-status-success">BEST MATCH</span><StatusBadge tone="success" className="!min-h-5 !px-2 !text-[9px]">{Math.round(recommendation.confidence * 100)}% match</StatusBadge></div><p className="mt-1.5 text-sm font-bold text-text-primary">{recommendation.driverName}</p><div className="mt-1 flex items-center justify-between gap-2"><p className="flex items-center gap-1.5 text-[11px] text-text-secondary"><span>ETA {recommendation.pickupEtaMinutes} min</span><span className="size-1 rounded-full bg-text-placeholder" aria-hidden="true" /><span>{recommendation.activeOrderCount} active orders</span></p><DriverStatusIndicator status={recommendation.driverStatus} showLabel={false} /></div></div><Button className="mt-[17px] w-full !h-[47px]" onClick={onReview} disabled={isApproved}>{isApproved ? 'Assignment approved' : <>Review Assignment <ArrowUpRight size={15} aria-hidden="true" /></>}</Button>{isApproved && <div className="mt-3 flex items-center gap-2 text-[11px] font-medium text-status-success"><Navigation size={13} aria-hidden="true" />{isLive ? 'Driver notified via live dispatch' : 'Driver notified in this demo'}</div>}</Card>
}
