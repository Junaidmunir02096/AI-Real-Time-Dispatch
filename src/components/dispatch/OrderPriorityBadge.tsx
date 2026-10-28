import type { OrderPriority } from '../../types/dispatch'
import { StatusBadge, type StatusTone } from '../ui/StatusBadge'

interface OrderPriorityBadgeProps {
  priority: OrderPriority
}

const priorityTone: Record<OrderPriority, StatusTone> = { normal: 'info', high: 'warning', urgent: 'danger' }
const priorityLabel: Record<OrderPriority, string> = { normal: 'Normal priority', high: 'High priority', urgent: 'Urgent priority' }

export function OrderPriorityBadge({ priority }: OrderPriorityBadgeProps) {
  return <StatusBadge tone={priorityTone[priority]} className="!min-h-5 !px-2 !text-[9px]">{priorityLabel[priority]}</StatusBadge>
}
