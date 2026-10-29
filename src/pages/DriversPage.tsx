import { useCallback, useState } from 'react'
import { Plus, Search, SlidersHorizontal } from 'lucide-react'
import { DriverDetailPanel } from '../components/drivers/DriverDetailPanel'
import { DriverFormModal, type DriverFormFields } from '../components/drivers/DriverFormModal'
import { FleetDriverList } from '../components/fleet/FleetDriverList'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { InlineNotice } from '../components/ui/InlineNotice'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices, activeDataSource } from '../services'
import type { DriverStatus, FleetDriver } from '../types/dispatch'

type DriverFilter = DriverStatus | 'all'

const initialsFor = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

export function DriversPage() {
  const [localDrivers, setLocalDrivers] = useState<FleetDriver[] | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<DriverFilter>('all')
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null)
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [editingDriver, setEditingDriver] = useState<FleetDriver | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const loadDrivers = useCallback(() => appServices.drivers.list(), [])
  const driverResource = useServiceResource('driver-directory', loadDrivers)
  const drivers = localDrivers ?? driverResource.data ?? []
  const filteredDrivers = drivers.filter((driver) => (statusFilter === 'all' || driver.status === statusFilter) && `${driver.name} ${driver.vehicleType} ${driver.vehicleLabel}`.toLowerCase().includes(query.toLowerCase()))
  const selectedDriver = drivers.find((driver) => driver.id === selectedDriverId) ?? drivers[0]
  const addDriver = (fields: DriverFormFields) => {
    if (activeDataSource === 'rest') {
      appServices.drivers.create(fields).then(() => loadDrivers()).then(() => {
        setLocalDrivers(null)
        setNotice('Driver was created.')
      }).catch((error) => {
        setNotice(`Failed to create driver: ${(error as Error).message}`)
      })
      return
    }
    const createdDriver: FleetDriver = { id: `drv-local-${drivers.length + 1}`, initials: initialsFor(fields.name), name: fields.name, status: fields.status, activeOrderCount: 0, capacity: fields.capacity, deliveriesToday: 0, rating: 4.7, vehicleType: fields.vehicleType, vehicleLabel: fields.vehicleLabel, currentLocation: { latitude: 0, longitude: 0, label: 'Dispatch HQ · simulated' } }
    setLocalDrivers((current) => [createdDriver, ...(current ?? drivers)])
    setSelectedDriverId(createdDriver.id)
    setIsAddOpen(false)
    setNotice(`${createdDriver.name} was added to the local driver directory.`)
  }
  const saveDriver = (fields: DriverFormFields) => {
    if (!editingDriver) return
    if (activeDataSource === 'rest') {
      appServices.drivers.update(selectedDriver!.id, fields).then(() => loadDrivers()).then(() => {
        setLocalDrivers(null)
        setNotice(`${fields.name}'s profile was updated.`)
      }).catch((error) => {
        setNotice(`Failed to update driver: ${(error as Error).message}`)
      })
      return
    }
    setLocalDrivers((current) => (current ?? drivers).map((driver) => driver.id === editingDriver.id ? { ...driver, ...fields, initials: initialsFor(fields.name), activeOrderCount: fields.status === 'offline' ? 0 : driver.activeOrderCount, currentOrderId: fields.status === 'offline' ? undefined : driver.currentOrderId } : driver))
    setEditingDriver(null)
    setNotice(`${fields.name}'s local profile was updated.`)
  }
  if (driverResource.loading) return <PageLoadingSkeleton rows={2} />
  if (driverResource.error) return <ErrorState message={driverResource.error.message} />
  if (!selectedDriver) return <EmptyState title="No drivers available" description="The mock driver service returned no directory records." />
  return <section aria-labelledby="drivers-title"><header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4"><div><h1 id="drivers-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Drivers</h1><p className="mt-2 text-[13px] text-text-secondary">Manage simulated driver availability, capacity, and assignments.</p></div><Button className="!h-[42px]" onClick={() => setIsAddOpen(true)}><Plus size={16} aria-hidden="true" />Add Driver</Button></header>{notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}<div className="flex flex-col gap-3 sm:flex-row"><div className="w-full sm:max-w-md"><Input density="compact" value={query} onChange={(event) => setQuery(event.target.value)} startAdornment={<Search size={16} aria-hidden="true" />} placeholder="Search drivers or vehicles..." aria-label="Search drivers" /></div><label className="flex h-[42px] items-center gap-2 rounded-control border border-border-default bg-white px-3 text-xs font-medium text-text-secondary"><SlidersHorizontal size={15} aria-hidden="true" /><span className="sr-only">Filter drivers by status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as DriverFilter)} className="bg-transparent text-xs font-medium text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><option value="all">All statuses</option><option value="available">Available</option><option value="on_trip">On trip</option><option value="offline">Offline</option></select></label></div><div className="mt-[18px] grid gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]"><FleetDriverList drivers={filteredDrivers} selectedDriverId={selectedDriverId ?? undefined} onSelectDriver={setSelectedDriverId} /><DriverDetailPanel driver={selectedDriver} onEdit={() => setEditingDriver(selectedDriver)} /></div>{isAddOpen && <DriverFormModal isOpen onClose={() => setIsAddOpen(false)} onSave={addDriver} />}{editingDriver && <DriverFormModal key={editingDriver.id} driver={editingDriver} isOpen onClose={() => setEditingDriver(null)} onSave={saveDriver} />}</section>
}
