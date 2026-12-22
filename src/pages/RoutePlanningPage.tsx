import { CheckCircle2, Clock3, Route, TriangleAlert } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { FleetMap } from '../components/dashboard/FleetMap'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { InlineNotice } from '../components/ui/InlineNotice'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import { fleetMapMarkers } from '../data/mock-fleet-data'
import { initialOperationsOrders } from '../data/mock-orders-data'
import type { FleetMapMarker, RoutePlanRecommendation } from '../types/dispatch'

export function RoutePlanningPage() {
  const drivers = useMemo(() => fleetMapMarkers.filter((marker) => initialOperationsOrders.some((order) => order.assignedDriverName === marker.label && (order.status === 'assigned' || order.status === 'in_transit'))), [])
  const [selectedDriverId, setSelectedDriverId] = useState(drivers[0]?.driverId ?? '')
  const [approved, setApproved] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const loadRecommendation = useCallback(() => selectedDriverId ? appServices.routePlanning.getRecommendation(selectedDriverId) : Promise.resolve(null), [selectedDriverId])
  const recommendation = useServiceResource<RoutePlanRecommendation | null>(`route-plan:${selectedDriverId}`, loadRecommendation)
  const selectedMarker = drivers.find((driver) => driver.driverId === selectedDriverId)
  const routeMarkers: readonly FleetMapMarker[] = recommendation.data?.stops.map((stop, index) => ({ id: `${stop.orderId}-${stop.kind}`, label: `${stop.sequence}. ${stop.kind} · ${stop.label}`, status: 'available', tone: stop.kind === 'dropoff' ? 'brand' : 'success', x: 20 + (index * 18) % 70, y: 30 + (index * 23) % 50 })) ?? []

  const approve = async () => {
    if (!recommendation.data) return
    await appServices.routePlanning.approve(selectedDriverId, recommendation.data)
    setApproved(true)
    setNotice('Route recommendation approved for review. Active assignments were not changed.')
  }

  if (recommendation.loading) return <PageLoadingSkeleton rows={3} />
  if (recommendation.error) return <ErrorState message={recommendation.error.message} />
  if (!recommendation.data || !selectedMarker) return <ErrorState message="No assigned multi-stop route is available for the selected driver." />

  return <section aria-labelledby="route-planning-title">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 id="route-planning-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Route Planning</h1><p className="mt-2 text-[13px] text-text-secondary">Review a stop sequence before it is used operationally. Recommendations never change assignments automatically.</p></div>
      <div className="flex items-center gap-2 rounded-control border border-status-warning/30 bg-status-warning/10 px-3 py-2 text-xs font-semibold text-text-primary"><TriangleAlert size={15} aria-hidden="true" />Geographic baseline fallback</div>
    </header>
    {notice && <InlineNotice onDismiss={() => setNotice(null)} tone={approved ? 'success' : 'info'}>{notice}</InlineNotice>}
    <div className="mt-[18px] grid gap-[18px] xl:grid-cols-[280px_minmax(0,1fr)]">
      <Card padding="md"><label htmlFor="route-driver" className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Driver</label><select id="route-driver" value={selectedDriverId} onChange={(event) => { setSelectedDriverId(event.target.value); setApproved(false); setNotice(null) }} className="mt-2 h-11 w-full rounded-control border border-border-default bg-surface-card px-3 text-sm text-text-primary focus-visible:outline-2 focus-visible:outline-brand-primary">{drivers.map((driver) => <option key={driver.driverId} value={driver.driverId}>{driver.label}</option>)}</select><div className="mt-5 border-t border-border-default pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Review gate</p><p className="mt-2 text-sm leading-6 text-text-secondary">Approval records the proposed sequence and audit decision. It does not reorder, reassign, or mark deliveries complete.</p></div></Card>
      <div className="grid gap-[18px]">
        <div className="grid gap-3 sm:grid-cols-3"><Metric icon={<Route size={16} />} label="Distance" value={`${recommendation.data.totalDistanceKm} km`} /><Metric icon={<Clock3 size={16} />} label="Travel time" value={`${recommendation.data.totalDurationMinutes} min`} /><Metric icon={<TriangleAlert size={16} />} label="Deadline violations" value={`${recommendation.data.deadlineViolationCount}`} /></div>
        <Card padding="none"><FleetMap markers={routeMarkers} onMarkerSelect={() => undefined} selectedMarkerId={undefined} source="simulated" className="mt-0 rounded-b-none" /><div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-default p-4"><p className="text-xs text-text-secondary">The current map is a simulated relative plot; no road geometry or live provider response is available.</p><Button onClick={() => void approve()} disabled={approved}><CheckCircle2 size={16} aria-hidden="true" />{approved ? 'Approved for review' : 'Approve route'}</Button></div></Card>
        <Card padding="md"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-base font-bold text-text-primary">Proposed stop order</h2><p className="mt-1 text-xs text-text-secondary">Baseline: {recommendation.data.baselineOrderIds.join(' → ') || 'No current order'}</p></div><p className="text-xs font-semibold text-brand-primary">Optimizer {recommendation.data.routingSource}</p></div><ol className="mt-4 grid gap-2">{recommendation.data.stops.map((stop) => <li key={`${stop.orderId}-${stop.kind}`} className="flex items-center gap-3 rounded-control border border-border-default px-3 py-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-primary">{stop.sequence}</span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-text-primary">{stop.kind === 'pickup' ? 'Pickup' : 'Drop-off'} · {stop.orderId}</span><span className="block truncate text-xs text-text-secondary">{stop.label}</span></span><span className="text-xs font-semibold text-text-secondary">ETA +{stop.etaMinutes} min</span></li>)}</ol></Card>
      </div>
    </div>
  </section>
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <Card padding="sm"><div className="flex items-center gap-2 text-xs font-semibold text-text-secondary">{icon}{label}</div><p className="mt-2 text-xl font-bold text-text-primary">{value}</p></Card>
}
