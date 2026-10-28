import { useState } from 'react'
import type { OrderPriority } from '../../types/dispatch'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'

export interface NewOrderDraft {
  customerName: string
  dropoff: string
  pickup: string
  priority: OrderPriority
}

interface CreateOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onCreate: (draft: NewOrderDraft) => void
}

const emptyDraft: NewOrderDraft = { customerName: '', pickup: '', dropoff: '', priority: 'normal' }

export function CreateOrderModal({ isOpen, onClose, onCreate }: CreateOrderModalProps) {
  const [draft, setDraft] = useState<NewOrderDraft>(emptyDraft)
  const [errors, setErrors] = useState<Partial<Record<keyof NewOrderDraft, string>>>({})

  const updateField = <Key extends keyof NewOrderDraft>(key: Key, value: NewOrderDraft[Key]) => { setDraft((current) => ({ ...current, [key]: value })); setErrors((current) => ({ ...current, [key]: undefined })) }
  const close = () => { setDraft(emptyDraft); setErrors({}); onClose() }
  const submit = (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); const nextErrors: Partial<Record<keyof NewOrderDraft, string>> = {}; if (!draft.customerName.trim()) nextErrors.customerName = 'Enter the customer name.'; if (!draft.pickup.trim()) nextErrors.pickup = 'Enter a pickup location.'; if (!draft.dropoff.trim()) nextErrors.dropoff = 'Enter a drop-off location.'; if (Object.keys(nextErrors).length) { setErrors(nextErrors); return } onCreate({ ...draft, customerName: draft.customerName.trim(), pickup: draft.pickup.trim(), dropoff: draft.dropoff.trim() }); setDraft(emptyDraft); setErrors({}) }

  return <Modal title="Create New Order" isOpen={isOpen} onClose={close}><form onSubmit={submit} className="grid gap-4"><p className="-mt-1 text-xs">This creates a local mock request for the frontend demo.</p><Input label="Customer name" value={draft.customerName} onChange={(event) => updateField('customerName', event.target.value)} error={errors.customerName} placeholder="e.g. Hameed Ali" /><Input label="Pickup location" value={draft.pickup} onChange={(event) => updateField('pickup', event.target.value)} error={errors.pickup} placeholder="e.g. Model Town, Bahawalpur" /><Input label="Drop-off location" value={draft.dropoff} onChange={(event) => updateField('dropoff', event.target.value)} error={errors.dropoff} placeholder="e.g. Satellite Town, Bahawalpur" /><label className="grid gap-1.5 text-sm font-medium text-text-primary" htmlFor="order-priority">Priority<select id="order-priority" value={draft.priority} onChange={(event) => updateField('priority', event.target.value as OrderPriority)} className="h-11 rounded-control border border-border-default bg-white px-3.5 text-sm font-normal text-text-primary outline-none transition-shadow focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"><option value="normal">Normal priority</option><option value="high">High priority</option><option value="urgent">Urgent priority</option></select></label><div className="mt-1 flex justify-end gap-3"><Button variant="secondary" onClick={close}>Cancel</Button><Button type="submit">Create order</Button></div></form></Modal>
}
