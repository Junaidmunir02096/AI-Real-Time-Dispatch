import { useCallback, useState } from 'react'
import type { OperationsOrder, OrderPriority } from '../../types/dispatch'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'

export interface EditableOrderFields {
  customerName: string
  dropoff: string
  pickup: string
  priority: OrderPriority
}

interface EditOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (fields: EditableOrderFields) => void
  order: OperationsOrder
}

export function EditOrderModal({ isOpen, onClose, onSave, order }: EditOrderModalProps) {
  const [fields, setFields] = useState<EditableOrderFields>({
    customerName: order.customerName,
    pickup: order.pickup.label,
    dropoff: order.dropoff.label,
    priority: order.priority,
  })
  const [errors, setErrors] = useState<Partial<Record<keyof EditableOrderFields, string>>>({})

  const update = useCallback(<Key extends keyof EditableOrderFields>(key: Key, value: EditableOrderFields[Key]) => {
    setFields((current) => ({ ...current, [key]: value }))
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current))
  }, [])

  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: Partial<Record<keyof EditableOrderFields, string>> = {}
    if (!fields.customerName.trim()) nextErrors.customerName = 'Enter the customer name.'
    if (!fields.pickup.trim()) nextErrors.pickup = 'Enter a pickup location.'
    if (!fields.dropoff.trim()) nextErrors.dropoff = 'Enter a drop-off location.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    onSave({
      ...fields,
      customerName: fields.customerName.trim(),
      pickup: fields.pickup.trim(),
      dropoff: fields.dropoff.trim(),
    })
  }

  return (
    <Modal title={`Edit order #${order.referenceCode ?? order.id}`} isOpen={isOpen} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        <Input
          id="edit-order-customer-name"
          label="Customer name"
          value={fields.customerName}
          error={errors.customerName}
          onChange={(event) => update('customerName', event.target.value)}
        />
        <Input
          id="edit-order-pickup"
          label="Pickup location"
          value={fields.pickup}
          error={errors.pickup}
          onChange={(event) => update('pickup', event.target.value)}
        />
        <Input
          id="edit-order-dropoff"
          label="Drop-off location"
          value={fields.dropoff}
          error={errors.dropoff}
          onChange={(event) => update('dropoff', event.target.value)}
        />
        <label className="grid gap-1.5 text-sm font-medium text-text-primary" htmlFor="edit-order-priority">
          Priority
          <select
            id="edit-order-priority"
            value={fields.priority}
            onChange={(event) => update('priority', event.target.value as OrderPriority)}
            className="h-11 rounded-control border border-border-default bg-surface-card px-3.5 text-sm font-normal text-text-primary outline-none transition-shadow focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
          >
            <option value="normal">Normal priority</option>
            <option value="high">High priority</option>
            <option value="urgent">Urgent priority</option>
          </select>
        </label>
        <div className="mt-1 flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save changes</Button>
        </div>
      </form>
    </Modal>
  )
}
