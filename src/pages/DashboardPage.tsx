import { useCallback, useEffect, useState } from 'react'
import { ArrowUpRight, Check, Clock3, Radio, TrendingUp } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { AiDispatchQueue } from '../components/dashboard/AiDispatchQueue'
import { FleetMap } from '../components/dashboard/FleetMap'
import { RecentDeliveriesTable } from '../components/dashboard/RecentDeliveriesTable'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { InlineNotice } from '../components/ui/InlineNotice'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { Modal } from '../components/ui/Modal'
import { StatCard } from '../components/ui/StatCard'
import { StatusBadge } from '../components/ui/StatusBadge'
import { useServiceResource } from '../hooks/useServiceResource'
import { activeDataSource, appServices } from '../services'
import { dispatchService } from '../services/dispatch-service'
import { subscribeToFleetUpdates } from '../services/notification-realtime'
import type { FleetMapMarker, RecentDelivery } from '../types/dispatch'

const metricIcons = { activeDeliveries: TrendingUp, onlineDrivers: Radio, averageEta: Clock3, onTimeRate: Check }

type DashboardDialog = 'assignment' | 'deliveries' | 'delivery' | null

export function DashboardPage() {
  const { csrfToken } = useAuth()
  const [dialog, setDialog] = useState<DashboardDialog>(null)
  const [assignmentApproved, setAssignmentApproved] = useState(false)
  const [isApproving, setIsApproving] = useState(false)
  const [approvalError, setApprovalError] = useState<string | null>(null)
  const [selectedDelivery, setSelectedDelivery] = useState<RecentDelivery | null>(null)
  const [selectedMarker, setSelectedMarker] = useState<FleetMapMarker | null>(null)
  const [currentTime, setCurrentTime] = useState(() => new Date())

  const loadOverview = useCallback(() => appServices.dashboard.getOverview(), [])
  const overview = useServiceResource('dashboard-overview', loadOverview)

  // Real-time live clock ticking every second
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Auto-refresh metrics and fleet map on Socket.IO real-time fleet events
  const reloadOverview = overview.reload
  useEffect(() => {
    const unsubscribe = subscribeToFleetUpdates(() => {
      void reloadOverview()
    })
    return unsubscribe
  }, [reloadOverview])

  const closeDialog = () => {
    setApprovalError(null)
    setDialog(null)
  }
  const openDelivery = (delivery: RecentDelivery) => { setSelectedDelivery(delivery); setDialog('delivery') }
  const approveAssignment = async () => {
    const recommendation = overview.data?.dispatchRecommendation
    if (!recommendation) return
    if (activeDataSource !== 'rest') {
      setAssignmentApproved(true)
      closeDialog()
      return
    }
    if (!csrfToken) {
      setApprovalError('Your session is missing a CSRF token. Refresh and try again.')
      return
    }
    setApprovalError(null)
    setIsApproving(true)
    try {
      await dispatchService.approve(recommendation.orderId, csrfToken)
      setAssignmentApproved(true)
      closeDialog()
      await reloadOverview()
    } catch (reason) {
      setApprovalError(reason instanceof Error ? reason.message : 'Unable to approve the assignment.')
    } finally {
      setIsApproving(false)
    }
  }

  if (overview.loading) return <PageLoadingSkeleton />
  if (overview.error || !overview.data) return <ErrorState message={overview.error?.message ?? 'Dashboard data is unavailable.'} />

  const { dispatchRecommendation, fleetMarkers, metrics, recentDeliveries } = overview.data

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(currentTime)

  return (
    <section aria-labelledby="dashboard-title">
      <div className="flex min-h-[84px] items-start justify-between">
        <div>
          <h1 id="dashboard-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">
            Operations Overview
          </h1>
          <p className="mt-2 text-[13px] text-text-secondary">
            Monitor your fleet, dispatch orders, and optimize deliveries in real time.
          </p>
        </div>
        <div className="hidden flex-col items-end gap-1.5 pt-2 lg:flex">
          <div className="flex items-center gap-2">
            <StatusBadge tone={activeDataSource === 'rest' ? 'success' : 'neutral'} showDot className="!min-h-5 !px-2 !text-[11px]">
              {activeDataSource === 'rest' ? 'Live PostgreSQL' : 'Simulation Demo'}
            </StatusBadge>
            <time className="text-xs font-medium text-text-secondary" dateTime={currentTime.toISOString()}>
              {formattedDate}
            </time>
          </div>
        </div>
      </div>

      <div className="grid gap-[17px] sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metricIcons[metric.id]
          return (
            <StatCard
              key={metric.id}
              label={metric.label}
              value={metric.value}
              trend={metric.trend}
              icon={<Icon size={18} />}
              iconTone={metric.id === 'onlineDrivers' || metric.id === 'averageEta' ? 'success' : 'brand'}
            />
          )
        })}
      </div>

      <div className="mt-[18px] grid gap-[18px] xl:grid-cols-[minmax(0,1fr)_366px]">
        <Card className="h-auto min-h-[402px] xl:h-[402px]" padding="md">
          <header className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[18px] font-bold leading-tight text-text-primary">Live Fleet Map</h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-text-secondary">
                <span>{fleetMarkers.length} tracked drivers</span>
                <span className="size-1 rounded-full bg-text-placeholder" aria-hidden="true" />
                <span>Backend dashboard snapshot</span>
              </p>
            </div>
            <StatusBadge tone={fleetMarkers.length ? 'success' : 'neutral'} showDot className="!min-h-6 !px-2.5 !text-[10px]">
              {fleetMarkers.length ? 'Live snapshot' : 'No locations'}
            </StatusBadge>
          </header>
          {fleetMarkers.length ? (
            <FleetMap markers={fleetMarkers} selectedMarkerId={selectedMarker?.id} onMarkerSelect={setSelectedMarker} source="gps" />
          ) : (
            <div className="mt-[18px] flex h-[296px] items-center justify-center rounded-[12px] bg-surface-muted text-center text-xs text-text-secondary">
              No driver locations are available in the dashboard snapshot.
            </div>
          )}
        </Card>
        {dispatchRecommendation ? (
          <AiDispatchQueue recommendation={dispatchRecommendation} isApproved={assignmentApproved} isLive={activeDataSource === 'rest'} onReview={() => setDialog('assignment')} />
        ) : (
          <Card className="min-h-[402px]" padding="md">
            <h2 className="text-[18px] font-bold leading-tight text-text-primary">Dispatch Queue</h2>
            <p className="mt-3 text-xs text-text-secondary">No pending unassigned orders require a recommendation right now.</p>
          </Card>
        )}
      </div>

      <RecentDeliveriesTable deliveries={recentDeliveries} onDeliverySelect={openDelivery} onViewAll={() => setDialog('deliveries')} />

      <Modal title="Review AI assignment" isOpen={dialog === 'assignment'} onClose={closeDialog}>
        {dispatchRecommendation && (
          <>
            <p>Assign order #{dispatchRecommendation.referenceCode ?? dispatchRecommendation.orderId} from {dispatchRecommendation.pickupLabel} to {dispatchRecommendation.dropoffLabel}.</p>
            <div className="mt-4 rounded-control bg-surface-muted p-3">
              <div className="flex items-center justify-between gap-4">
                <span className="font-semibold text-text-primary">{dispatchRecommendation.driverName}</span>
                <StatusBadge tone="success">{Math.round(dispatchRecommendation.confidence * 100)}% match</StatusBadge>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-xs">
                <span>Pickup ETA: {dispatchRecommendation.pickupEtaMinutes} min</span>
                <span className="size-1 rounded-full bg-text-placeholder" aria-hidden="true" />
                <span>{dispatchRecommendation.activeOrderCount} active orders</span>
              </p>
            </div>
            {approvalError && <div className="mt-4"><InlineNotice tone="danger" onDismiss={() => setApprovalError(null)}>{approvalError}</InlineNotice></div>}
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={closeDialog} disabled={isApproving}>Cancel</Button>
              <Button onClick={() => void approveAssignment()} isLoading={isApproving}>Approve assignment <ArrowUpRight size={15} aria-hidden="true" /></Button>
            </div>
          </>
        )}
      </Modal>

      <Modal title="Recent deliveries" isOpen={dialog === 'deliveries'} onClose={closeDialog}>
        {recentDeliveries[0] ? (
          <>
            <p>Recent persisted deliveries are shown in the Orders page.</p>
            <div className="mt-4 rounded-control bg-surface-muted p-3">
              <strong className="text-text-primary">#{recentDeliveries[0].id}</strong>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                <span>{recentDeliveries[0].driverName}</span>
                <span className="size-1 rounded-full bg-text-placeholder" aria-hidden="true" />
                <span>{recentDeliveries[0].zone}</span>
                <span className="size-1 rounded-full bg-text-placeholder" aria-hidden="true" />
                <span>{recentDeliveries[0].etaMinutes} min</span>
              </p>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal title={selectedDelivery ? `Order #${selectedDelivery.id}` : 'Delivery details'} isOpen={dialog === 'delivery'} onClose={closeDialog}>
        {selectedDelivery && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p>Driver: <strong className="text-text-primary">{selectedDelivery.driverName}</strong></p>
              <StatusBadge tone={selectedDelivery.status === 'in_transit' ? 'info' : 'success'}>
                {selectedDelivery.status === 'in_transit' ? 'In transit' : 'Delivered'}
              </StatusBadge>
            </div>
            <p className="mt-3">{selectedDelivery.zone}; estimated arrival in {selectedDelivery.etaMinutes} min.</p>
          </>
        )}
      </Modal>
    </section>
  )
}
