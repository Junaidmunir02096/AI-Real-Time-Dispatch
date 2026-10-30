import type { FleetDriver } from '../../types/dispatch'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/States'
import { DriverStatusIndicator } from '../dashboard/DriverStatusIndicator'
import { cn } from '../../lib/cn'

interface FleetDriverListProps {
  drivers: readonly FleetDriver[]
  onSelectDriver: (driverId: string) => void
  selectedDriverId?: string
  sourceLabel?: string
}

export function FleetDriverList({ drivers, onSelectDriver, selectedDriverId, sourceLabel = 'Simulated driver availability and workload' }: FleetDriverListProps) {
  return <Card className="mt-[18px]" padding="none"><div className="border-b border-border-default px-5 py-4"><h2 className="text-[16px] font-bold text-text-primary">Driver List</h2><p className="mt-1 text-xs text-text-secondary">{sourceLabel}</p></div>{drivers.length === 0 ? <div className="p-5"><EmptyState title="No drivers found" description="Try another search term or availability filter." /></div> : <div className="grid divide-y divide-border-default md:grid-cols-2 md:divide-x md:divide-y-0 xl:grid-cols-3">{drivers.map((driver) => <button key={driver.id} type="button" onClick={() => onSelectDriver(driver.id)} className={cn('flex min-h-[94px] items-center gap-3 p-4 text-left transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-primary', selectedDriverId === driver.id && 'bg-brand-soft/35')} aria-pressed={selectedDriverId === driver.id}><span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-primary">{driver.initials}</span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><strong className="truncate text-[13px] text-text-primary">{driver.name}</strong><DriverStatusIndicator status={driver.status} showLabel={false} /></span><span className="mt-1 block truncate text-[11px] text-text-secondary">{driver.vehicleType} · {driver.vehicleLabel}</span><span className="mt-1 block text-[11px] text-text-secondary">{driver.locationStatus ? `${driver.locationStatus} GPS · ` : ''}{driver.activeOrderCount}/{driver.capacity} active capacity</span></span></button>)}</div>}</Card>
}
