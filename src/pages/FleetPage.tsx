import { useEffect, useMemo, useState } from 'react'
import { Search, SlidersHorizontal } from 'lucide-react'
import { FleetMap } from '../components/dashboard/FleetMap'
import { DriverStatusIndicator } from '../components/dashboard/DriverStatusIndicator'
import { FleetDriverDetails } from '../components/fleet/FleetDriverDetails'
import { FleetDriverList } from '../components/fleet/FleetDriverList'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { StatusBadge } from '../components/ui/StatusBadge'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { liveTrackingService, type LiveFleetSnapshot, type LocationConnectionStatus } from '../services/live-tracking-service'
import type { DriverStatus } from '../types/dispatch'

type FleetFilter = DriverStatus | 'all'
const emptyDrivers: readonly LiveFleetSnapshot['drivers'][number][] = []

export function FleetPage() {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<FleetFilter>('all')
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<LiveFleetSnapshot | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [connectionStatus, setConnectionStatus] = useState<LocationConnectionStatus>('connecting')

  useEffect(() => {
    let isCurrent = true
    const refresh = () => liveTrackingService.getSnapshot().then((data) => {
      if (!isCurrent) return
      setSnapshot(data)
      setSelectedDriverId((current) => current ?? data.drivers[0]?.id ?? null)
      setError(null)
    }).catch((refreshError: unknown) => {
      if (isCurrent) setError(refreshError instanceof Error ? refreshError : new Error('Unable to load live fleet data.'))
    }).finally(() => { if (isCurrent) setIsLoading(false) })

    void refresh()
    const unsubscribe = liveTrackingService.subscribe(() => { void refresh() }, setConnectionStatus)
    const freshnessTimer = window.setInterval(() => { void refresh() }, 30_000)
    return () => {
      isCurrent = false
      unsubscribe()
      window.clearInterval(freshnessTimer)
    }
  }, [])

  const drivers = snapshot?.drivers ?? emptyDrivers
  const normalizedQuery = query.trim().toLowerCase()
  const filteredDrivers = useMemo(() => drivers.filter((driver) => (statusFilter === 'all' || driver.status === statusFilter) && `${driver.name} ${driver.vehicleLabel} ${driver.currentLocation.label}`.toLowerCase().includes(normalizedQuery)), [drivers, normalizedQuery, statusFilter])
  const visibleMarkers = useMemo(() => (snapshot?.markers ?? []).filter((marker) => filteredDrivers.some((driver) => driver.id === marker.driverId)), [filteredDrivers, snapshot?.markers])
  const selectedDriver = drivers.find((driver) => driver.id === selectedDriverId) ?? drivers[0]

  if (isLoading) return <PageLoadingSkeleton rows={2} />
  if (error && !snapshot) return <ErrorState message={error.message} />
  if (!selectedDriver) return <EmptyState title="No fleet drivers available" description="The tracking API returned no driver records." />

  return <section aria-labelledby="fleet-title">
    <header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4"><div><h1 id="fleet-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Live Fleet</h1><p className="mt-2 text-[13px] text-text-secondary">Last reported real GPS positions from on-duty driver browsers.</p></div><StatusBadge tone={connectionStatus === 'connected' ? 'success' : connectionStatus === 'connecting' ? 'warning' : 'danger'} showDot>{connectionStatus === 'connected' ? 'Realtime connected' : connectionStatus}</StatusBadge></header>
    {error && <p role="status" className="mb-4 text-sm text-status-warning">Realtime refresh failed: {error.message}</p>}
    <div className="grid gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]"><Card className="min-h-[460px]" padding="md"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-[18px] font-bold text-text-primary">Fleet GPS positions</h2><p className="mt-1 text-xs text-text-secondary">Markers are plotted relatively from actual coordinates; this is not a road-navigation map.</p></div><div className="flex items-center gap-2"><DriverStatusIndicator status="available" /><DriverStatusIndicator status="on_trip" /></div></div><FleetMap className="!mt-4 !h-[390px] sm:!h-[390px]" markers={visibleMarkers} source="gps" selectedMarkerId={snapshot?.markers.find((marker) => marker.driverId === selectedDriverId)?.id} onMarkerSelect={(marker) => marker.driverId && setSelectedDriverId(marker.driverId)} /></Card><FleetDriverDetails driver={selectedDriver} /></div>
    <div className="mt-[18px] flex flex-col gap-3 sm:flex-row"><div className="w-full sm:max-w-md"><Input density="compact" value={query} onChange={(event) => setQuery(event.target.value)} startAdornment={<Search size={16} aria-hidden="true" />} placeholder="Search drivers, vehicle, or coordinates..." aria-label="Search fleet drivers" /></div><label className="flex h-[42px] items-center gap-2 rounded-control border border-border-default bg-white px-3 text-xs font-medium text-text-secondary"><SlidersHorizontal size={15} aria-hidden="true" /><span className="sr-only">Filter by driver status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as FleetFilter)} className="bg-transparent text-xs font-medium text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><option value="all">All statuses</option><option value="available">Available</option><option value="on_trip">On trip</option><option value="offline">Offline</option></select></label></div>
    <FleetDriverList drivers={filteredDrivers} selectedDriverId={selectedDriver.id} onSelectDriver={setSelectedDriverId} sourceLabel="Database-backed duty, workload, and GPS freshness" />
  </section>
}
