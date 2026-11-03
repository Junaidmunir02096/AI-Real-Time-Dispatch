import { useCallback, useState } from 'react'
import { Plus } from 'lucide-react'
import { CreateOrderModal, type NewOrderDraft } from '../components/dispatch/CreateOrderModal'
import { PendingDeliveryRequests } from '../components/dispatch/PendingDeliveryRequests'
import { RecommendationPanel } from '../components/dispatch/RecommendationPanel'
import { Button } from '../components/ui/Button'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { InlineNotice } from '../components/ui/InlineNotice'
import { useServiceResource } from '../hooks/useServiceResource'
import { dispatchService } from '../services/dispatch-service'
import { driverDirectoryService } from '../services/driver-directory-service'
import type { DispatchRecommendation } from '../types/dispatch'
import { useAuth } from '../auth/useAuth'

export function DispatchPage() {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [isCreateOrderOpen, setIsCreateOrderOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { csrfToken } = useAuth()

  const loadQueue = useCallback(() => dispatchService.listPendingOrders(), [])
  const loadDriverDirectory = useCallback(() => driverDirectoryService.list(), [])
  const queue = useServiceResource('dispatch-queue', loadQueue)
  const driverDirectory = useServiceResource('dispatch-drivers', loadDriverDirectory)
  const orders = queue.data ?? []
  const selectedOrder = orders.find((order) => order.id === selectedOrderId) ?? orders[0]
  const loadRecommendation = useCallback(() => selectedOrder ? dispatchService.getRecommendation(selectedOrder.id) : Promise.resolve(null), [selectedOrder])
  const recommendation = useServiceResource<DispatchRecommendation | null>(`dispatch-recommendation:${selectedOrder?.id ?? 'none'}`, loadRecommendation)
  const selectedRecommendation = recommendation.data
  const recommendedDriver = selectedRecommendation ? driverDirectory.data?.find((driver) => driver.id === selectedRecommendation.driverId) : undefined
  const pendingOrders = orders.filter((order) => order.status === 'unassigned')

  const createOrder = async (draft: NewOrderDraft) => {
    if (!csrfToken) {
      setNotice('Your session security token is missing. Please sign in again.')
      return
    }
    setIsSubmitting(true)
    try {
      const createdOrder = await dispatchService.createOrder({ customerName: draft.customerName, priority: draft.priority, pickupLabel: draft.pickup, dropoffLabel: draft.dropoff }, csrfToken)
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
      setNotice(error instanceof Error ? error.message : 'The assignment could not be completed.')
      await queue.reload()
    } finally {
      setIsSubmitting(false)
    }
  }

  if (queue.loading || driverDirectory.loading || (selectedOrder && (recommendation.loading || recommendation.data?.orderId !== selectedOrder.id))) return <PageLoadingSkeleton rows={2} />
  if (queue.error || driverDirectory.error || recommendation.error) return <ErrorState message={queue.error?.message ?? driverDirectory.error?.message ?? recommendation.error?.message} />
  if (!selectedOrder || !selectedRecommendation || !recommendedDriver) return <ErrorState message="A dispatch recommendation is unavailable for the selected order." />

  return <section aria-labelledby="dispatch-center-title"><header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4"><div><h1 id="dispatch-center-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Dispatch Center</h1><p className="mt-2 text-[13px] text-text-secondary">Review backend recommendations and persist dispatcher approvals.</p></div><Button className="!h-[42px]" onClick={() => setIsCreateOrderOpen(true)} disabled={isSubmitting}><Plus size={16} aria-hidden="true" />Create New Order</Button></header><InlineNotice tone="info">Live mode: queue, recommendations, orders, assignments, and notifications are backed by PostgreSQL. Realtime notifications require the backend Socket.IO server.</InlineNotice>{notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}<div className="grid gap-[18px] xl:grid-cols-[392px_minmax(0,1fr)]"><PendingDeliveryRequests orders={pendingOrders} selectedOrderId={selectedOrderId ?? undefined} onSelectOrder={setSelectedOrderId} /><RecommendationPanel order={selectedOrder} recommendation={selectedRecommendation} driver={recommendedDriver} isAssigned={selectedOrder.status === 'assigned'} onApprove={() => void approveAssignment()} /></div><CreateOrderModal isOpen={isCreateOrderOpen} onClose={() => setIsCreateOrderOpen(false)} onCreate={(draft) => void createOrder(draft)} /></section>
}
