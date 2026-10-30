import type { OrderStatus } from '../../types/dispatch'
import { StatusBadge, type StatusTone } from '../ui/StatusBadge'

const statusTone: Record<OrderStatus, StatusTone> = { unassigned: 'warning', assigned: 'info', in_transit: 'info', delivered: 'success', failed: 'danger', cancelled: 'danger' }
const statusLabel: Record<OrderStatus, string> = { unassigned: 'Unassigned', assigned: 'Assigned', in_transit: 'In transit', delivered: 'Delivered', failed: 'Failed delivery', cancelled: 'Cancelled' }

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <StatusBadge tone={statusTone[status]} className="!min-h-6 !px-2.5">{statusLabel[status]}</StatusBadge>
}
