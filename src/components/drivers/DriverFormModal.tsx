import { useCallback, useState } from 'react'
import type { DriverStatus, FleetDriver } from '../../types/dispatch'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'

export interface DriverFormFields {
  capacity: number
  email: string
  name: string
  status: DriverStatus
  vehicleLabel: string
  vehicleType: string
}

interface DriverFormModalProps {
  driver?: FleetDriver
  isOpen: boolean
  onClose: () => void
  onSave: (fields: DriverFormFields) => void
}

export function DriverFormModal({ driver, isOpen, onClose, onSave }: DriverFormModalProps) {
  const [fields, setFields] = useState<DriverFormFields>({
    email: driver?.accountEmail ?? '',
    name: driver?.name ?? '',
    vehicleType: driver?.vehicleType ?? '',
    vehicleLabel: driver?.vehicleLabel ?? '',
    capacity: driver?.capacity ?? 3,
    status: driver?.status ?? 'available',
  })
  const [errors, setErrors] = useState<Partial<Record<'email' | 'name' | 'vehicleLabel', string>>>({})

  const update = useCallback(<Key extends keyof DriverFormFields>(key: Key, value: DriverFormFields[Key]) => {
    setFields((current) => ({ ...current, [key]: value }))
  }, [])

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: Partial<Record<'email' | 'name' | 'vehicleLabel', string>> = {}
    if (!driver && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) {
      nextErrors.email = 'Enter the driver email address.'
    }
    if (!fields.name.trim()) nextErrors.name = 'Enter the driver name.'
    if (!fields.vehicleLabel.trim()) nextErrors.vehicleLabel = 'Enter a vehicle plate or identifier.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    onSave({
      ...fields,
      email: fields.email.trim().toLowerCase(),
      name: fields.name.trim(),
      vehicleType: fields.vehicleType.trim() || 'Delivery vehicle',
      vehicleLabel: fields.vehicleLabel.trim(),
    })
  }

  return (
    <Modal title={driver ? `Edit ${driver.name}` : 'Add Driver'} isOpen={isOpen} onClose={onClose}>
      <form className="grid gap-4" onSubmit={save}>
        <p className="-mt-1 text-xs text-text-secondary">
          {driver
            ? 'Update the driver profile.'
            : 'The driver will receive a one-time invitation link to create their own password.'}
        </p>
        {!driver && (
          <Input
            id="driver-form-email"
            label="Driver email"
            type="email"
            autoComplete="email"
            value={fields.email}
            error={errors.email}
            onChange={(event) => {
              update('email', event.target.value)
              setErrors((current) => ({ ...current, email: undefined }))
            }}
            placeholder="driver@example.com"
          />
        )}
        <Input
          id="driver-form-name"
          label="Driver name"
          value={fields.name}
          error={errors.name}
          onChange={(event) => {
            update('name', event.target.value)
            setErrors((current) => ({ ...current, name: undefined }))
          }}
          placeholder="e.g. Zara Ahmed"
        />
        <Input
          id="driver-form-vehicle-type"
          label="Vehicle type"
          value={fields.vehicleType}
          onChange={(event) => update('vehicleType', event.target.value)}
          placeholder="e.g. Suzuki Alto"
        />
        <Input
          id="driver-form-vehicle-plate"
          label="Vehicle plate / ID"
          value={fields.vehicleLabel}
          error={errors.vehicleLabel}
          onChange={(event) => {
            update('vehicleLabel', event.target.value)
            setErrors((current) => ({ ...current, vehicleLabel: undefined }))
          }}
          placeholder="e.g. BWP-1204"
        />
        <div className={driver ? 'grid gap-3' : 'grid grid-cols-2 gap-3'}>
          {!driver && (
            <label className="grid gap-1.5 text-sm font-medium text-text-primary" htmlFor="driver-form-status">
              Availability
              <select
                id="driver-form-status"
                value={fields.status}
                onChange={(event) => update('status', event.target.value as DriverStatus)}
                className="h-11 rounded-control border border-border-default bg-surface-card px-3 text-sm font-normal text-text-primary outline-none focus:border-brand-primary"
              >
                <option value="available">Available</option>
                <option value="offline">Offline</option>
              </select>
            </label>
          )}
          <label className="grid gap-1.5 text-sm font-medium text-text-primary" htmlFor="driver-form-capacity">
            Capacity
            <select
              id="driver-form-capacity"
              value={fields.capacity}
              onChange={(event) => update('capacity', Number(event.target.value))}
              className="h-11 rounded-control border border-border-default bg-surface-card px-3 text-sm font-normal text-text-primary outline-none focus:border-brand-primary"
            >
              <option value="1">1 order</option>
              <option value="2">2 orders</option>
              <option value="3">3 orders</option>
              <option value="4">4 orders</option>
            </select>
          </label>
        </div>
        <div className="mt-1 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">{driver ? 'Save driver' : 'Create invitation'}</Button>
        </div>
      </form>
    </Modal>
  )
}
