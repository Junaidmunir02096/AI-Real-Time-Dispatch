import { useCallback, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { DriverDetailPanel } from '../components/drivers/DriverDetailPanel'
import { DriverFormModal, type DriverFormFields } from '../components/drivers/DriverFormModal'
import { FleetDriverList } from '../components/fleet/FleetDriverList'
import { Button } from '../components/ui/Button'
import { FilterDropdown, type FilterDropdownOption } from '../components/ui/FilterDropdown'
import { Input } from '../components/ui/Input'
import { InlineNotice } from '../components/ui/InlineNotice'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { useServiceResource } from '../hooks/useServiceResource'
import { driverDirectoryService } from '../services/driver-directory-service'
import { useAuth } from '../auth/useAuth'
import type { DriverStatus, FleetDriver } from '../types/dispatch'

type DriverFilter = DriverStatus | 'all'

const driverFilterOptions: readonly FilterDropdownOption<DriverFilter>[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'available', label: 'Available', dotClass: 'bg-status-online' },
  { value: 'on_trip', label: 'On trip', dotClass: 'bg-brand-primary' },
  { value: 'offline', label: 'Offline', dotClass: 'bg-text-placeholder' },
]

export function DriversPage() {
  const { csrfToken } = useAuth()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<DriverFilter>('all')
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null)
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [editingDriver, setEditingDriver] = useState<FleetDriver | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const loadDrivers = useCallback(() => driverDirectoryService.list(), [])
  const driverResource = useServiceResource('driver-directory', loadDrivers)
  const drivers = driverResource.data ?? []
  const filteredDrivers = drivers.filter((driver) => (statusFilter === 'all' || driver.status === statusFilter) && `${driver.name} ${driver.vehicleType} ${driver.vehicleLabel}`.toLowerCase().includes(query.toLowerCase()))
  const selectedDriver = drivers.find((driver) => driver.id === selectedDriverId) ?? drivers[0]
  const [inviteLink, setInviteLink] = useState<string | null>(null)

  const addDriver = async (fields: DriverFormFields) => {
    if (!csrfToken) return setNotice('Your session security token is missing. Please sign in again.')
    try {
      const createdDriver = await driverDirectoryService.create(fields, csrfToken)
      setIsAddOpen(false)
      setNotice(`Driver ${createdDriver.name} was added.`)
      if (createdDriver.invitationToken) {
        const fullLink = `${window.location.origin}/accept-invitation?token=${createdDriver.invitationToken}`
        setInviteLink(fullLink)
      }
      await driverResource.reload()
    } catch (error) {
      setNotice(`Failed to create driver: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  const saveDriver = (fields: DriverFormFields) => {
    if (!editingDriver) return
    if (!csrfToken) return setNotice('Your session security token is missing. Please sign in again.')
    driverDirectoryService.update(editingDriver.id, fields, editingDriver.version ?? 1, csrfToken).then(async () => {
      setEditingDriver(null)
      setNotice(`${fields.name}'s profile was updated.`)
      await driverResource.reload()
    }).catch((error: unknown) => setNotice(`Failed to update driver: ${error instanceof Error ? error.message : 'Unknown error'}`))
  }

  if (driverResource.loading) return <PageLoadingSkeleton rows={2} />
  if (driverResource.error) return <ErrorState message={driverResource.error.message} />
  if (!selectedDriver) return <EmptyState title="No drivers available" description="Create a driver profile to begin building the directory." />

  return (
    <section aria-labelledby="drivers-title">
      <header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4">
        <div>
          <h1 id="drivers-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Drivers</h1>
          <p className="mt-2 text-[13px] text-text-secondary">Manage database-backed driver profiles and secure account invitations.</p>
        </div>
        <Button className="!h-[42px]" onClick={() => setIsAddOpen(true)}>
          <Plus size={16} aria-hidden="true" />Add Driver
        </Button>
      </header>
      {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}
      {inviteLink && (
        <div className="my-3 rounded-control border border-status-success bg-surface-muted p-3 text-sm">
          <p className="font-semibold text-text-primary">One-time driver invitation</p>
          <p className="mt-1 break-all text-xs text-text-secondary">{inviteLink}</p>
          <button className="mt-2 text-xs font-semibold text-brand-primary underline" onClick={() => void navigator.clipboard.writeText(inviteLink)}>Copy invitation link</button>
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full sm:max-w-md">
          <Input density="compact" value={query} onChange={(event) => setQuery(event.target.value)} startAdornment={<Search size={16} aria-hidden="true" />} placeholder="Search drivers or vehicles..." aria-label="Search drivers" />
        </div>
        <FilterDropdown<DriverFilter>
          value={statusFilter}
          onChange={setStatusFilter}
          options={driverFilterOptions}
          label="Filter drivers by status"
          menuTitle="Filter by status"
        />
      </div>
      <div className="mt-[18px] grid gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <FleetDriverList sourceLabel="Database-backed driver profiles, workload, and account status" drivers={filteredDrivers} selectedDriverId={selectedDriverId ?? undefined} onSelectDriver={setSelectedDriverId} />
        <DriverDetailPanel driver={selectedDriver} onEdit={() => setEditingDriver(selectedDriver)} />
      </div>
      {isAddOpen && <DriverFormModal isOpen onClose={() => setIsAddOpen(false)} onSave={(fields) => void addDriver(fields)} />}
      {editingDriver && <DriverFormModal key={editingDriver.id} driver={editingDriver} isOpen onClose={() => setEditingDriver(null)} onSave={(fields) => void saveDriver(fields)} />}
    </section>
  )
}
