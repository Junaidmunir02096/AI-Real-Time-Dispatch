import { Clock3, Pencil, UserRound, XCircle } from 'lucide-react'
import type { OperationsOrder } from '../../types/dispatch'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { OrderPriorityBadge } from '../dispatch/OrderPriorityBadge'
import { RouteLocations } from '../dispatch/RouteLocations'
import { OrderStatusBadge } from './OrderStatusBadge'

interface OrderDetailsPanelProps {
  onCancel: () => void
  onEdit: () => void
  order: OperationsOrder
}

export function OrderDetailsPanel({ onCancel, onEdit, order }: OrderDetailsPanelProps) {
  const isClosed = order.status === 'cancelled' || order.status === 'delivered'
  return <Card className="min-h-[494px]" padding="md"><header className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-brand-primary">Order details</p><div className="mt-1.5 flex items-center gap-2"><h2 className="text-[19px] font-bold text-text-primary">#{order.id}</h2><OrderPriorityBadge priority={order.priority} /></div></div><OrderStatusBadge status={order.status} /></header><div className="mt-5 rounded-control bg-surface-muted p-3"><span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-text-secondary"><UserRound size={13} />Customer</span><strong className="mt-1.5 block text-sm text-text-primary">{order.customerName}</strong><p className="mt-1 text-[11px] text-text-secondary">{order.assignedDriverName ? `Assigned to ${order.assignedDriverName}` : 'No driver assigned yet'}</p></div><div className="my-5 border-t border-border-default" /><RouteLocations pickup={order.pickup} dropoff={order.dropoff} variant="detail" /><div className="mt-5 flex items-center gap-2 rounded-control bg-brand-soft px-3 py-2.5 text-xs text-text-secondary"><Clock3 size={15} className="text-brand-primary" /><span><strong className="text-text-primary">{order.estimatedDeliveryMinutes ? `${order.estimatedDeliveryMinutes} min` : 'Completed'}</strong> · {order.updatedLabel}</span></div><div className="mt-6 grid gap-3 sm:grid-cols-2"><Button variant="secondary" onClick={onEdit} disabled={isClosed}><Pencil size={15} aria-hidden="true" />Edit order</Button><Button variant="danger" onClick={onCancel} disabled={isClosed}><XCircle size={15} aria-hidden="true" />Cancel order</Button></div></Card>
}
