import { useCallback, useState } from 'react'
import { Search, SlidersHorizontal } from 'lucide-react'
import { FleetMap } from '../components/dashboard/FleetMap'
import { DriverStatusIndicator } from '../components/dashboard/DriverStatusIndicator'
import { FleetDriverDetails } from '../components/fleet/FleetDriverDetails'
import { FleetDriverList } from '../components/fleet/FleetDriverList'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { StatusBadge } from '../components/ui/StatusBadge'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import type { DriverStatus } from '../types/dispatch'

type FleetFilter = DriverStatus | 'all'

export function FleetPage() {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<FleetFilter>('all')
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null)
  const loadFleet = useCallback(() => appServices.tracking.getFleetSnapshot(), [])
  const fleet = useServiceResource('fleet-snapshot', loadFleet)
  const drivers = fleet.data?.drivers ?? []
  const filteredDrivers = drivers.filter((driver) => (statusFilter === 'all' || driver.status === statusFilter) && `${driver.name} ${driver.vehicleLabel} ${driver.currentLocation.label}`.toLowerCase().includes(query.toLowerCase()))
  const visibleMarkers = (fleet.data?.markers ?? []).filter((marker) => filteredDrivers.some((driver) => driver.id === marker.driverId))
  const selectedDriver = drivers.find((driver) => driver.id === selectedDriverId) ?? drivers[0]

  if (fleet.loading) return <PageLoadingSkeleton rows={2} />
  if (fleet.error) return <ErrorState message={fleet.error.message} />
  if (!selectedDriver) return <EmptyState title="No fleet drivers available" description="The mock tracking service returned no drivers." />

  return <section aria-labelledby="fleet-title"><header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4"><div><h1 id="fleet-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Live Fleet</h1><p className="mt-2 text-[13px] text-text-secondary">Monitor simulated driver availability and operations across Bahawalpur.</p></div><StatusBadge tone="success" showDot className="!min-h-7">Simulated feed</StatusBadge></header><div className="grid gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]"><Card className="min-h-[460px]" padding="md"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-[18px] font-bold text-text-primary">Fleet Map</h2><p className="mt-1 text-xs text-text-secondary">Markers represent static demo driver positions.</p></div><div className="flex items-center gap-2"><DriverStatusIndicator status="available" /><DriverStatusIndicator status="on_trip" /></div></div><FleetMap className="!mt-4 !h-[390px] sm:!h-[390px]" markers={visibleMarkers} selectedMarkerId={fleet.data?.markers.find((marker) => marker.driverId === selectedDriverId)?.id} onMarkerSelect={(marker) => marker.driverId && setSelectedDriverId(marker.driverId)} /></Card><FleetDriverDetails driver={selectedDriver} /></div><div className="mt-[18px] flex flex-col gap-3 sm:flex-row"><div className="w-full sm:max-w-md"><Input density="compact" value={query} onChange={(event) => setQuery(event.target.value)} startAdornment={<Search size={16} aria-hidden="true" />} placeholder="Search drivers, vehicle, or area..." aria-label="Search fleet drivers" /></div><label className="flex h-[42px] items-center gap-2 rounded-control border border-border-default bg-white px-3 text-xs font-medium text-text-secondary"><SlidersHorizontal size={15} aria-hidden="true" /><span className="sr-only">Filter by driver status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as FleetFilter)} className="bg-transparent text-xs font-medium text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><option value="all">All statuses</option><option value="available">Available</option><option value="on_trip">On trip</option><option value="offline">Offline</option></select></label></div><FleetDriverList drivers={filteredDrivers} selectedDriverId={selectedDriverId ?? undefined} onSelectDriver={setSelectedDriverId} /></section>
}
