import type { DispatchOrder } from '../../types/dispatch'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/States'
import { OrderPriorityBadge } from './OrderPriorityBadge'
import { RouteLocations } from './RouteLocations'
import { cn } from '../../lib/cn'

interface PendingDeliveryRequestsProps {
  onSelectOrder: (orderId: string) => void
  orders: readonly DispatchOrder[]
  selectedOrderId?: string
}

export function PendingDeliveryRequests({ onSelectOrder, orders, selectedOrderId }: PendingDeliveryRequestsProps) {
  return <Card className="min-h-[462px] xl:min-h-[590px]" padding="md"><header className="flex items-start justify-between gap-3"><div><h2 className="text-[18px] font-bold leading-tight text-text-primary">Pending Requests</h2><p className="mt-1 text-xs text-text-secondary">Orders awaiting driver assignment</p></div><span className="grid size-8 place-items-center rounded-control bg-brand-soft text-xs font-bold text-brand-primary">{orders.length}</span></header>{orders.length === 0 ? <div className="mt-8"><EmptyState title="No pending requests" description="New delivery requests will appear here." /></div> : <div className="mt-5 grid gap-3">{orders.map((order) => <button key={order.id} type="button" onClick={() => onSelectOrder(order.id)} className={cn('rounded-control border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary', selectedOrderId === order.id ? 'border-brand-primary bg-brand-soft/35 shadow-sm' : 'border-border-default bg-surface-card hover:border-brand-light hover:bg-surface-muted')} aria-pressed={selectedOrderId === order.id}><div className="flex items-center justify-between gap-2"><strong className="text-[13px] text-text-primary">Order #{order.referenceCode ?? order.id}</strong><OrderPriorityBadge priority={order.priority} /></div><p className="mt-1 flex items-center gap-1.5 text-[11px] text-text-secondary"><span>{order.customerName}</span><span className="size-1 rounded-full bg-text-placeholder" aria-hidden="true" /><span>{order.requestedLabel}</span></p><div className="mt-3"><RouteLocations pickup={order.pickup} dropoff={order.dropoff} /></div></button>)}</div>}</Card>
}
