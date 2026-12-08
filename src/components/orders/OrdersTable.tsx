import { ArrowRight } from 'lucide-react'
import type { OperationsOrder } from '../../types/dispatch'
import { Table, type TableColumn } from '../ui/Table'
import { OrderPriorityBadge } from '../dispatch/OrderPriorityBadge'
import { OrderStatusBadge } from './OrderStatusBadge'

interface OrdersTableProps {
  onSelectOrder: (order: OperationsOrder) => void
  orders: readonly OperationsOrder[]
}

const columns: readonly TableColumn<OperationsOrder>[] = [
  { id: 'order', header: 'Order', className: 'w-[13%]', cell: (order) => <strong className="break-all text-[12px]">#{order.referenceCode ?? order.id}</strong> },
  { id: 'customer', header: 'Customer', className: 'w-[18%]', cell: (order) => <span className="text-[12px]">{order.customerName}</span> },
  { id: 'route', header: 'Route', className: 'w-[27%]', cell: (order) => <span className="inline-flex items-center gap-1 text-[12px] text-text-secondary"><span>{order.pickup.label.split(',')[0]}</span><ArrowRight size={12} aria-hidden="true" /><span>{order.dropoff.label.split(',')[0]}</span></span> },
  { id: 'priority', header: 'Priority', className: 'w-[15%]', cell: (order) => <OrderPriorityBadge priority={order.priority} /> },
  { id: 'eta', header: 'ETA', className: 'w-[10%]', cell: (order) => <span className="text-[12px]">{order.estimatedDeliveryMinutes ? `${order.estimatedDeliveryMinutes} min` : '—'}</span> },
  { id: 'status', header: 'Status', className: 'w-[17%]', cell: (order) => <OrderStatusBadge status={order.status} /> },
]

export function OrdersTable({ onSelectOrder, orders }: OrdersTableProps) {
  return <Table label="Orders" columns={columns} data={orders} onRowClick={onSelectOrder} emptyMessage="No orders match the selected filters." />
}
