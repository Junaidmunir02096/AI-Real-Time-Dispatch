import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { CreateOrderModal, type NewOrderDraft } from '../components/dispatch/CreateOrderModal'
import { PendingDeliveryRequests } from '../components/dispatch/PendingDeliveryRequests'
import { RecommendationPanel } from '../components/dispatch/RecommendationPanel'
import { Button } from '../components/ui/Button'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { InlineNotice } from '../components/ui/InlineNotice'
import { useServiceResource } from '../hooks/useServiceResource'
import { dispatchService } from '../services/dispatch-service'
import { BrowserApiError } from '../services/browser-api'
import { driverDirectoryService } from '../services/driver-directory-service'
import { shouldRefreshForOrderEvent, subscribeToDriverDuty, subscribeToOrderStatus } from '../services/notification-realtime'
import type { DispatchRecommendation } from '../types/dispatch'
import { useAuth } from '../auth/useAuth'

export function DispatchPage() {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [isCreateOrderOpen, setIsCreateOrderOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { csrfToken } = useAuth()

  const handleCloseCreateOrder = useCallback(() => setIsCreateOrderOpen(false), [])

  const loadQueue = useCallback(() => dispatchService.listPendingOrders(), [])
  const loadDriverDirectory = useCallback(() => driverDirectoryService.list(), [])
  const queue = useServiceResource('dispatch-queue', loadQueue)
  const driverDirectory = useServiceResource('dispatch-drivers', loadDriverDirectory)
  const orders = queue.data ?? []
  const pendingOrders = orders.filter((order) => order.status === 'unassigned')
  const selectedOrder = pendingOrders.find((order) => order.id === selectedOrderId) ?? pendingOrders[0]
  const loadRecommendation = useCallback(() => selectedOrder ? dispatchService.getRecommendation(selectedOrder.id) : Promise.resolve(null), [selectedOrder])
  const recommendation = useServiceResource<DispatchRecommendation | null>(`dispatch-recommendation:${selectedOrder?.id ?? 'none'}`, loadRecommendation)
  const selectedRecommendation = recommendation.data
  const matchedDriver = selectedRecommendation ? driverDirectory.data?.find((driver) => driver.id === selectedRecommendation.driverId) : undefined
  const candidateWinner = selectedRecommendation?.policies.workloadAware.candidates[0]
  const fallbackDriver = selectedRecommendation && candidateWinner ? {
    id: candidateWinner.driverId,
    name: candidateWinner.driverName,
    initials: candidateWinner.driverName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase(),
    status: 'available' as const,
    activeOrderCount: candidateWinner.activeOrderCount,
    currentLocation: { latitude: 0, longitude: 0, label: 'GPS' },
    rating: 0,
  } : undefined
  const recommendedDriver = matchedDriver ?? fallbackDriver

  // Keep the queue version map in a ref so the socket effect does not resubscribe on each reload.
  const queueVersionsRef = useRef<Map<string, number>>(new Map())
  const queueReloadRef = useRef(queue.reload)
  const recommendationReloadRef = useRef(recommendation.reload)
  const driverDirectoryReloadRef = useRef(driverDirectory.reload)

  useEffect(() => {
    queueReloadRef.current = queue.reload
    recommendationReloadRef.current = recommendation.reload
    driverDirectoryReloadRef.current = driverDirectory.reload
  })

  useEffect(() => {
    queueVersionsRef.current = new Map((queue.data ?? []).map((order) => [order.id, order.version ?? 0]))
  }, [queue.data])

  useEffect(() => {
    let timer: number | undefined
    const scheduleRefresh = () => {
      if (timer !== undefined) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void queueReloadRef.current()
        void recommendationReloadRef.current()
        void driverDirectoryReloadRef.current()
      }, 250)
    }
    const unsubscribeOrderStatus = subscribeToOrderStatus((event) => {
      if (!shouldRefreshForOrderEvent(queueVersionsRef.current.get(event.orderId), event.version)) return
      scheduleRefresh()
    }, scheduleRefresh)
    const unsubscribeDriverDuty = subscribeToDriverDuty(scheduleRefresh)
    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
      unsubscribeOrderStatus()
      unsubscribeDriverDuty()
    }
  }, [])

  const createOrder = async (draft: NewOrderDraft) => {
    if (!csrfToken) {
      setNotice('Your session security token is missing. Please sign in again.')
      return
    }
    setIsSubmitting(true)
    try {
      const createdOrder = await dispatchService.createOrder({ customerName: draft.customerName, priority: draft.priority, pickupLabel: draft.pickup, pickupLatitude: draft.pickupLatitude, pickupLongitude: draft.pickupLongitude, dropoffLabel: draft.dropoff, dropoffLatitude: draft.dropoffLatitude, dropoffLongitude: draft.dropoffLongitude }, csrfToken)
      setSelectedOrderId(createdOrder.id)
      setIsCreateOrderOpen(false)
      await queue.reload()
      setNotice(`Order #${createdOrder.referenceCode ?? createdOrder.id} was created and persisted.`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The order could not be created.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const approveAssignment = async () => {
    if (!selectedOrder || selectedOrder.status !== 'unassigned') {
      setNotice('This order has already been assigned and cannot be assigned twice.')
      return
    }
    if (!csrfToken) {
      setNotice('Your session security token is missing. Please sign in again.')
      return
    }
    setIsSubmitting(true)
    try {
      await dispatchService.approve(selectedOrder.id, csrfToken)
      await queue.reload()
      setNotice(`Assignment approved for order #${selectedOrder.referenceCode ?? selectedOrder.id}. The driver was notified.`)
    } catch (error) {
      const isConflict = error instanceof BrowserApiError && error.status === 409
      setNotice(isConflict
        ? `Dispatch conflict: ${error.message} The queue was refreshed; review the latest recommendation before retrying.`
        : error instanceof Error ? error.message : 'The assignment could not be completed.')
      await queue.reload()
    } finally {
      setIsSubmitting(false)
    }
  }

  if ((queue.loading && !queue.data) || (driverDirectory.loading && !driverDirectory.data)) return <PageLoadingSkeleton rows={2} />
  if (queue.error || driverDirectory.error) {
    return (
      <ErrorState
        message={queue.error?.message ?? driverDirectory.error?.message}
        onRetry={() => { void queue.reload(); void driverDirectory.reload() }}
      />
    )
  }

  return (
    <section aria-labelledby="dispatch-center-title">
      <header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4">
        <div>
          <h1 id="dispatch-center-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">
            Dispatch Center
          </h1>
          <p className="mt-2 text-[13px] text-text-secondary">
            Review backend recommendations and persist dispatcher approvals.
          </p>
        </div>
        <Button className="!h-[42px]" onClick={() => setIsCreateOrderOpen(true)} disabled={isSubmitting}>
          <Plus size={16} aria-hidden="true" />
          Create New Order
        </Button>
      </header>

      <InlineNotice tone="info">
        Live mode: queue, recommendations, orders, assignments, and notifications are backed by PostgreSQL. Realtime notifications require the backend Socket.IO server.
      </InlineNotice>

      {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}

      <div className="grid gap-[18px] xl:grid-cols-[392px_minmax(0,1fr)]">
        <PendingDeliveryRequests
          orders={pendingOrders}
          selectedOrderId={selectedOrderId ?? undefined}
          onSelectOrder={setSelectedOrderId}
        />

        {pendingOrders.length === 0 ? (
          <div className="min-h-[462px] xl:min-h-[590px] grid place-items-center rounded-card border border-border-default bg-surface-card p-8">
            <p className="text-sm text-text-secondary">No pending orders to dispatch. Click &ldquo;Create New Order&rdquo; to add one.</p>
          </div>
        ) : recommendation.loading || (!recommendation.error && Boolean(recommendation.data) && Boolean(selectedOrder) && recommendation.data?.orderId !== selectedOrder?.id) ? (
          <div className="min-h-[462px] xl:min-h-[590px] p-6 rounded-card border border-border-default bg-surface-card">
            <PageLoadingSkeleton rows={2} />
          </div>
        ) : recommendation.error ? (
          <div className="min-h-[462px] xl:min-h-[590px] grid place-items-center rounded-card border border-border-default bg-surface-card p-8">
            <ErrorState
              message={recommendation.error.message}
              onRetry={() => void recommendation.reload()}
            />
          </div>
        ) : !selectedRecommendation || !recommendedDriver ? (
          <div className="min-h-[462px] xl:min-h-[590px] grid place-items-center rounded-card border border-border-default bg-surface-card p-8 text-center">
            <p className="text-sm font-semibold text-text-primary">No eligible driver available</p>
            <p className="mt-1 text-xs text-text-secondary">All drivers may be off duty, at full capacity, or too far away for this order.</p>
          </div>
        ) : (
          <RecommendationPanel
            order={selectedOrder}
            recommendation={selectedRecommendation}
            driver={recommendedDriver}
            isAssigned={selectedOrder.status === 'assigned'}
            isApproving={isSubmitting}
            onApprove={() => void approveAssignment()}
          />
        )}
      </div>

      <CreateOrderModal
        isOpen={isCreateOrderOpen}
        onClose={handleCloseCreateOrder}
        onCreate={(draft) => void createOrder(draft)}
      />
    </section>
  )
}
