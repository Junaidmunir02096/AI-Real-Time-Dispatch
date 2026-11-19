import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { FleetMap } from '../components/dashboard/FleetMap'
import { DriverStatusIndicator } from '../components/dashboard/DriverStatusIndicator'
import { FleetDriverDetails } from '../components/fleet/FleetDriverDetails'
import { FleetDriverList } from '../components/fleet/FleetDriverList'
import { Card } from '../components/ui/Card'
import { FilterDropdown, type FilterDropdownOption } from '../components/ui/FilterDropdown'
import { Input } from '../components/ui/Input'
import { StatusBadge } from '../components/ui/StatusBadge'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import {
  liveTrackingService,
  positionMarkers,
  type DriverLocationPatch,
  type LiveFleetSnapshot,
  type LocationConnectionStatus,
} from '../services/live-tracking-service'
import type { DriverStatus } from '../types/dispatch'

type FleetFilter = DriverStatus | 'all'
const emptyDrivers: readonly LiveFleetSnapshot['drivers'][number][] = []

const fleetFilterOptions: readonly FilterDropdownOption<FleetFilter>[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'available', label: 'Available', dotClass: 'bg-status-online' },
  { value: 'on_trip', label: 'On trip', dotClass: 'bg-brand-primary' },
  { value: 'offline', label: 'Offline', dotClass: 'bg-text-placeholder' },
]

/**
 * Apply a lightweight GPS patch to the snapshot without a full REST re-fetch.
 * Only the patched driver's lat/lng and marker position are updated.
 */
function applyLocationPatch(
  prev: LiveFleetSnapshot | null,
  patch: DriverLocationPatch,
): LiveFleetSnapshot | null {
  if (!prev) return null
  const updatedDrivers = prev.drivers.map((driver) => {
    if (driver.id !== patch.driverId) return driver
    return {
      ...driver,
      currentLocation: {
        latitude: patch.latitude,
        longitude: patch.longitude,
        label: driver.currentLocation.label,
      },
      locationRecordedAt: patch.recordedAt,
      locationStatus: 'online' as const,
    }
  })
  return {
    ...prev,
    drivers: updatedDrivers,
    markers: positionMarkers(updatedDrivers),
  }
}

export function FleetPage() {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<FleetFilter>('all')
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<LiveFleetSnapshot | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [connectionStatus, setConnectionStatus] = useState<LocationConnectionStatus>('connecting')

  const handleLocationPatch = useCallback((patch: DriverLocationPatch) => {
    setSnapshot((prev) => applyLocationPatch(prev, patch))
  }, [])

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
    // Pass the patch handler: location events now update state locally instead of triggering a full re-fetch.
    // Duty/order changes still trigger a full refresh via the onChange callback.
    const unsubscribe = liveTrackingService.subscribe(
      () => { void refresh() },
      setConnectionStatus,
      handleLocationPatch,
    )
    // 30 s backup sync keeps the snapshot fresh against any missed patches
    const freshnessTimer = window.setInterval(() => { void refresh() }, 30_000)
    return () => {
      isCurrent = false
      unsubscribe()
      window.clearInterval(freshnessTimer)
    }
  }, [handleLocationPatch])

  const drivers = snapshot?.drivers ?? emptyDrivers
  const normalizedQuery = query.trim().toLowerCase()
  const filteredDrivers = useMemo(() => drivers.filter((driver) => (statusFilter === 'all' || driver.status === statusFilter) && `${driver.name} ${driver.vehicleLabel} ${driver.currentLocation.label}`.toLowerCase().includes(normalizedQuery)), [drivers, normalizedQuery, statusFilter])
  const visibleMarkers = useMemo(() => (snapshot?.markers ?? []).filter((marker) => filteredDrivers.some((driver) => driver.id === marker.driverId)), [filteredDrivers, snapshot?.markers])
  const selectedDriver = drivers.find((driver) => driver.id === selectedDriverId) ?? drivers[0]

  if (isLoading) return <PageLoadingSkeleton rows={2} />
  if (error && !snapshot) return <ErrorState message={error.message} />
  if (!selectedDriver) return <EmptyState title="No fleet drivers available" description="The tracking API returned no driver records." />

  return (
    <section aria-labelledby="fleet-title">
      <header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4">
        <div>
          <h1 id="fleet-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Live Fleet</h1>
          <p className="mt-2 text-[13px] text-text-secondary">Last reported real GPS positions from on-duty driver browsers.</p>
        </div>
        <StatusBadge tone={connectionStatus === 'connected' ? 'success' : connectionStatus === 'connecting' ? 'warning' : 'danger'} showDot>
          {connectionStatus === 'connected' ? 'Realtime connected' : connectionStatus}
        </StatusBadge>
      </header>
      {error && <p role="status" className="mb-4 text-sm text-status-warning">Realtime refresh failed: {error.message}</p>}
      <div className="grid gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-h-[460px]" padding="md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-[18px] font-bold text-text-primary">Fleet GPS positions</h2>
              <p className="mt-1 text-xs text-text-secondary">Markers are plotted relatively from actual coordinates; this is not a road-navigation map.</p>
            </div>
            <div className="flex items-center gap-2">
              <DriverStatusIndicator status="available" />
              <DriverStatusIndicator status="on_trip" />
            </div>
          </div>
          <FleetMap
            className="!mt-4 !h-[390px] sm:!h-[390px]"
            markers={visibleMarkers}
            source="gps"
            selectedMarkerId={snapshot?.markers.find((marker) => marker.driverId === selectedDriverId)?.id}
            onMarkerSelect={(marker) => marker.driverId && setSelectedDriverId(marker.driverId)}
          />
        </Card>
        <FleetDriverDetails driver={selectedDriver} />
      </div>
      <div className="mt-[18px] flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full sm:max-w-md">
          <Input
            density="compact"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            startAdornment={<Search size={16} aria-hidden="true" />}
            placeholder="Search drivers, vehicle, or coordinates..."
            aria-label="Search fleet drivers"
          />
        </div>
        <FilterDropdown<FleetFilter>
          value={statusFilter}
          onChange={setStatusFilter}
          options={fleetFilterOptions}
          label="Filter by driver status"
          menuTitle="Filter by status"
        />
      </div>
      <FleetDriverList
        drivers={filteredDrivers}
        selectedDriverId={selectedDriver.id}
        onSelectDriver={setSelectedDriverId}
        sourceLabel="Database-backed duty, workload, and GPS freshness"
      />
    </section>
  )
}

export default FleetPage
