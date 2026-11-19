import { CheckCircle2, Clock3, PackageCheck, RefreshCw, Truck, XCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { InlineNotice } from '../components/ui/InlineNotice'
import { getPublicTracking, type PublicTrackingRecord } from '../services/public-tracking-service'

const timelineLabels: Record<string, string> = {
  order_received: 'Order received',
  delivery_scheduled: 'Delivery scheduled',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  delivery_exception: 'Delivery exception',
  retry_scheduled: 'Delivery rescheduled',
  cancelled: 'Order cancelled',
  status_updated: 'Status updated',
}

const statusIcon = (type: string) => type === 'delivered' ? CheckCircle2 : type === 'delivery_exception' || type === 'cancelled' ? XCircle : type === 'out_for_delivery' ? Truck : PackageCheck

export function PublicTrackingPage() {
  const { token = '' } = useParams()
  const [record, setRecord] = useState<PublicTrackingRecord | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!token) throw new Error('A tracking link is required.')
    setError(null)
    const next = await getPublicTracking(token, signal)
    setRecord(next)
  }, [token])

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        await load(controller.signal)
      } catch (loadError: unknown) {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Unable to load tracking.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    const interval = window.setInterval(() => { void load() }, 30_000)
    return () => { controller.abort(); window.clearInterval(interval) }
  }, [load])

  if (loading) return <main className="min-h-screen bg-surface-canvas px-4 py-8 sm:px-6"><div className="mx-auto max-w-2xl"><PageLoadingSkeleton rows={3} /></div></main>
  if (!record) return <main className="min-h-screen bg-surface-canvas px-4 py-8 sm:px-6"><div className="mx-auto max-w-2xl"><ErrorState message={error ?? 'This tracking link is invalid or no longer available.'} onRetry={() => { setLoading(true); void load().finally(() => setLoading(false)) }} /></div></main>

  return <main className="min-h-screen bg-surface-canvas px-4 py-8 sm:px-6">
    <div className="mx-auto max-w-2xl">
      <header className="text-center"><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-primary">{record.organizationName}</p><h1 className="mt-2 text-[28px] font-bold tracking-tight text-text-primary">Track your delivery</h1><p className="mt-2 text-sm text-text-secondary">Shipment {record.referenceCode}</p></header>
      <Card className="mt-6" padding="lg">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Current status</p><h2 className="mt-1 text-2xl font-bold text-text-primary">{record.statusLabel}</h2></div><div className="rounded-full bg-brand-soft px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-brand-primary">{record.status.replaceAll('_', ' ')}</div></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-control bg-brand-soft p-3"><div className="flex items-center gap-2 text-xs font-semibold text-brand-primary"><Clock3 size={15} aria-hidden="true" />Delivery estimate</div><p className="mt-2 text-sm font-semibold text-text-primary">{record.eta.label}</p>{record.eta.promisedDeliveryAt && <p className="mt-1 text-sm text-text-secondary">{new Date(record.eta.promisedDeliveryAt).toLocaleString()}</p>}</div><div className="rounded-control bg-surface-muted p-3"><div className="flex items-center gap-2 text-xs font-semibold text-text-secondary"><RefreshCw size={15} aria-hidden="true" />Last updated</div><p className="mt-2 text-sm font-semibold text-text-primary">{new Date(record.lastUpdatedAt).toLocaleString()}</p><p className="mt-1 text-xs text-text-secondary">Updates refresh automatically.</p></div></div>
        {record.status === 'delivered' && <InlineNotice><strong>Delivery confirmed.</strong> Your order was marked delivered by the delivery team.</InlineNotice>}
        {record.status === 'failed' && <InlineNotice tone="warning">There is an exception with this delivery. The delivery team will update the schedule when it is resolved.</InlineNotice>}
        {record.status === 'cancelled' && <InlineNotice tone="danger">This order has been cancelled. Please contact the sender if you need help.</InlineNotice>}
        <section className="mt-7" aria-labelledby="tracking-timeline-title"><h2 id="tracking-timeline-title" className="text-base font-bold text-text-primary">Delivery progress</h2><ol className="mt-4 grid gap-0">{record.timeline.map((event, index) => { const Icon = statusIcon(event.type); return <li key={`${event.type}-${event.occurredAt}-${index}`} className="relative flex gap-3 pb-5 last:pb-0"><div className={`relative z-10 grid size-8 shrink-0 place-items-center rounded-full ${event.isCurrent ? 'bg-brand-primary text-white' : 'bg-brand-soft text-brand-primary'}`}><Icon size={15} aria-hidden="true" /></div>{index < record.timeline.length - 1 && <span className="absolute left-4 top-8 h-full w-px bg-border-default" aria-hidden="true" />}<div className="min-w-0 pt-1"><p className="text-sm font-semibold text-text-primary">{timelineLabels[event.type] ?? 'Delivery update'}</p><time className="mt-1 block text-xs text-text-secondary" dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleString()}</time></div></li> })}</ol></section>
      </Card>
      <p className="mt-5 text-center text-xs leading-5 text-text-secondary">This link provides limited shipment status only. Driver location, contact details, and internal dispatch information are not shared.</p>
    </div>
  </main>
}
