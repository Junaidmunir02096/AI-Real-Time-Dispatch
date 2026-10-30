import { BriefcaseBusiness, CarFront, MapPin, PackageCheck, Star } from 'lucide-react'
import type { FleetDriver } from '../../types/dispatch'
import { Card } from '../ui/Card'
import { StatusBadge, type StatusTone } from '../ui/StatusBadge'
import { DriverStatusIndicator } from '../dashboard/DriverStatusIndicator'

const locationTone: Record<NonNullable<FleetDriver['locationStatus']>, StatusTone> = {
  online: 'success',
  stale: 'warning',
  offline: 'neutral',
}

export function FleetDriverDetails({ driver }: { driver: FleetDriver }) {
  const isGps = driver.locationStatus !== undefined
  return <Card className="min-h-[460px]" padding="md">
    <header className="flex items-start justify-between gap-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-brand-primary">Selected driver</p><div className="mt-2 flex items-center gap-3"><span className="grid size-11 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-primary">{driver.initials}</span><div><h2 className="text-[18px] font-bold leading-tight text-text-primary">{driver.name}</h2><DriverStatusIndicator className="mt-1" status={driver.status} /></div></div></div>
      <StatusBadge tone={isGps ? locationTone[driver.locationStatus!] : 'neutral'} className="!min-h-6 !px-2.5 !text-[10px]">{isGps ? driver.locationStatus!.toUpperCase() : 'SIMULATED'}</StatusBadge>
    </header>
    <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-control bg-surface-muted p-3"><span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-secondary"><BriefcaseBusiness size={13} />Capacity</span><strong className="mt-2 block text-[20px] leading-none text-text-primary">{driver.activeOrderCount}/{driver.capacity}</strong><p className="mt-1 text-[10px] text-text-secondary">active orders</p></div><div className="rounded-control bg-surface-muted p-3"><span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-secondary"><PackageCheck size={13} />Today</span><strong className="mt-2 block text-[20px] leading-none text-text-primary">{driver.deliveriesToday}</strong><p className="mt-1 text-[10px] text-text-secondary">deliveries</p></div></div>
    <div className="my-5 border-t border-border-default" />
    <dl className="grid gap-4">
      <div className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-primary"><CarFront size={15} /></span><div><dt className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Vehicle</dt><dd className="mt-1 text-[13px] font-medium text-text-primary">{driver.vehicleType} · {driver.vehicleLabel}</dd></div></div>
      <div className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-control bg-status-success-surface text-status-success"><MapPin size={15} /></span><div><dt className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">{isGps ? 'Last GPS position' : 'Last simulated location'}</dt><dd className="mt-1 text-[13px] font-medium text-text-primary">{driver.currentLocation.label}</dd>{isGps && driver.locationRecordedAt && <p className="mt-1 text-[10px] text-text-secondary">Received {new Date(driver.locationRecordedAt).toLocaleString()}</p>}</div></div>
      <div className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-control bg-status-warning-surface text-status-warning"><Star size={15} /></span><div><dt className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">Service rating</dt><dd className="mt-1 text-[13px] font-medium text-text-primary">{driver.rating.toFixed(1)} / 5.0{driver.currentOrderId ? ` · Current order #${driver.currentOrderId}` : ''}</dd></div></div>
    </dl>
  </Card>
}
