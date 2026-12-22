import { useCallback, useState } from 'react'
import type { OrderPriority } from '../../types/dispatch'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { LocationInput, type LocationSuggestion } from '../ui/LocationInput'
import { Modal } from '../ui/Modal'

export interface NewOrderDraft {
  customerName: string
  dropoff: string
  dropoffLatitude?: number
  dropoffLongitude?: number
  pickup: string
  pickupLatitude?: number
  pickupLongitude?: number
  priority: OrderPriority
}

interface CreateOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onCreate: (draft: NewOrderDraft) => void
}

const emptyDraft: NewOrderDraft = {
  customerName: '',
  pickup: '',
  dropoff: '',
  priority: 'normal',
}

export function CreateOrderModal({ isOpen, onClose, onCreate }: CreateOrderModalProps) {
  const [draft, setDraft] = useState<NewOrderDraft>(emptyDraft)
  const [errors, setErrors] = useState<Partial<Record<'customerName' | 'pickup' | 'dropoff', string>>>({})

  const updateField = useCallback(<Key extends keyof NewOrderDraft>(key: Key, value: NewOrderDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }))
    if (key === 'customerName' || key === 'pickup' || key === 'dropoff') {
      setErrors((current) => (current[key as 'customerName' | 'pickup' | 'dropoff'] ? { ...current, [key]: undefined } : current))
    }
  }, [])

  /** When the user types freely in pickup without selecting from dropdown — clear stale coords */
  const handlePickupChange = useCallback((text: string) => {
    // Free text has no verified coordinates; require an explicit suggestion selection.
    setDraft((current) => ({ ...current, pickup: text, pickupLatitude: undefined, pickupLongitude: undefined }))
    setErrors((current) => (current.pickup ? { ...current, pickup: undefined } : current))
  }, [])

  const handlePickupSelect = useCallback((suggestion: LocationSuggestion) => {
    setDraft((current) => ({
      ...current,
      pickup: suggestion.label,
      pickupLatitude: suggestion.latitude,
      pickupLongitude: suggestion.longitude,
    }))
    setErrors((current) => ({ ...current, pickup: undefined }))
  }, [])

  const handleDropoffChange = useCallback((text: string) => {
    // Free text has no verified coordinates; require an explicit suggestion selection.
    setDraft((current) => ({ ...current, dropoff: text, dropoffLatitude: undefined, dropoffLongitude: undefined }))
    setErrors((current) => (current.dropoff ? { ...current, dropoff: undefined } : current))
  }, [])

  const handleDropoffSelect = useCallback((suggestion: LocationSuggestion) => {
    setDraft((current) => ({
      ...current,
      dropoff: suggestion.label,
      dropoffLatitude: suggestion.latitude,
      dropoffLongitude: suggestion.longitude,
    }))
    setErrors((current) => ({ ...current, dropoff: undefined }))
  }, [])

  const close = useCallback(() => {
    setDraft(emptyDraft)
    setErrors({})
    onClose()
  }, [onClose])

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: Partial<Record<'customerName' | 'pickup' | 'dropoff', string>> = {}
    if (!draft.customerName.trim()) nextErrors.customerName = 'Enter the customer name.'
    if (!draft.pickup.trim()) nextErrors.pickup = 'Enter a pickup location.'
    else if (draft.pickupLatitude === undefined || draft.pickupLongitude === undefined) nextErrors.pickup = 'Select a pickup suggestion so the order can be routed.'
    if (!draft.dropoff.trim()) nextErrors.dropoff = 'Enter a drop-off location.'
    else if (draft.dropoffLatitude === undefined || draft.dropoffLongitude === undefined) nextErrors.dropoff = 'Select a drop-off suggestion so the destination is known.'

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }

    onCreate({
      ...draft,
      customerName: draft.customerName.trim(),
      pickup: draft.pickup.trim(),
      dropoff: draft.dropoff.trim(),
    })
    setDraft(emptyDraft)
    setErrors({})
  }

  return (
    <Modal title="Create New Order" isOpen={isOpen} onClose={close}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="-mt-1 text-xs text-text-secondary">
          The order will be saved to the backend dispatch queue.
        </p>
        <Input
          id="create-order-customer-name"
          label="Customer name"
          value={draft.customerName}
          onChange={(event) => updateField('customerName', event.target.value)}
          error={errors.customerName}
          placeholder="e.g. Hameed Ali"
        />
        <LocationInput
          id="create-order-pickup"
          label="Pickup location"
          value={draft.pickup}
          onChange={handlePickupChange}
          onSelect={handlePickupSelect}
          error={errors.pickup}
          placeholder="e.g. Model Town, Bahawalpur"
        />
        <LocationInput
          id="create-order-dropoff"
          label="Drop-off location"
          value={draft.dropoff}
          onChange={handleDropoffChange}
          onSelect={handleDropoffSelect}
          error={errors.dropoff}
          placeholder="e.g. Satellite Town, Bahawalpur"
        />
        <label className="grid gap-1.5 text-sm font-medium text-text-primary" htmlFor="create-order-priority">
          Priority
          <select
            id="create-order-priority"
            value={draft.priority}
            onChange={(event) => updateField('priority', event.target.value as OrderPriority)}
            className="h-11 rounded-control border border-border-default bg-surface-card px-3.5 text-sm font-normal text-text-primary outline-none transition-shadow focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
          >
            <option value="normal">Normal priority</option>
            <option value="high">High priority</option>
            <option value="urgent">Urgent priority</option>
          </select>
        </label>
        <div className="mt-1 flex justify-end gap-3">
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit">Create order</Button>
        </div>
      </form>
    </Modal>
  )
}
