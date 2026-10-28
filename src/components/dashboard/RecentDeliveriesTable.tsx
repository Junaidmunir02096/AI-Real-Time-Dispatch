import { ArrowRight } from 'lucide-react'
import type { RecentDelivery } from '../../types/dispatch'
import { Card } from '../ui/Card'
import { StatusBadge } from '../ui/StatusBadge'
import { Table, type TableColumn } from '../ui/Table'
import { DriverStatusIndicator } from './DriverStatusIndicator'

interface RecentDeliveriesTableProps {
  deliveries: readonly RecentDelivery[]
  onDeliverySelect: (delivery: RecentDelivery) => void
  onViewAll: () => void
}

const columns: readonly TableColumn<RecentDelivery>[] = [
  { id: 'order', header: 'Order', className: 'w-[18%]', cell: (delivery) => <strong className="text-[12px] font-semibold">#{delivery.id}</strong> },
  { id: 'driver', header: 'Driver', className: 'w-[21%]', cell: (delivery) => <span className="inline-flex items-center gap-1.5 text-[12px]"><DriverStatusIndicator status={delivery.driverStatus} showLabel={false} />{delivery.driverName}</span> },
  { id: 'zone', header: 'Zone', className: 'w-[28%]', cell: (delivery) => <span className="text-[12px]">{delivery.zone}</span> },
  { id: 'eta', header: 'ETA', className: 'w-[14%]', cell: (delivery) => <span className="text-[12px]">{delivery.etaMinutes} min</span> },
  { id: 'status', header: 'Status', className: 'w-[19%]', cell: (delivery) => <StatusBadge tone={delivery.status === 'in_transit' ? 'info' : 'success'} className="!min-h-6 !px-2.5">{delivery.status === 'in_transit' ? 'In transit' : 'Delivered'}</StatusBadge> },
]

export function RecentDeliveriesTable({ deliveries, onDeliverySelect, onViewAll }: RecentDeliveriesTableProps) {
  return <Card className="mt-[18px] overflow-hidden" padding="none"><div className="flex items-center justify-between gap-4 px-[18px] pt-3.5"><h2 className="text-[16px] font-bold leading-tight text-text-primary">Recent Deliveries</h2><button type="button" onClick={onViewAll} className="inline-flex items-center gap-1 rounded-md text-[11px] font-semibold text-brand-primary transition-colors hover:text-brand-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">View all orders <ArrowRight size={12} aria-hidden="true" /></button></div><div className="px-[18px] pb-1"><Table label="Recent deliveries" columns={columns} data={deliveries} density="compact" onRowClick={onDeliverySelect} /></div></Card>
}
