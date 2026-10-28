import { useCallback, useState } from 'react'
import { Plus } from 'lucide-react'
import { CreateOrderModal, type NewOrderDraft } from '../components/dispatch/CreateOrderModal'
import { PendingDeliveryRequests } from '../components/dispatch/PendingDeliveryRequests'
import { RecommendationPanel } from '../components/dispatch/RecommendationPanel'
import { Button } from '../components/ui/Button'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { InlineNotice } from '../components/ui/InlineNotice'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import type { DispatchOrder, DispatchRecommendation } from '../types/dispatch'

export function DispatchPage() {
  const [localOrders, setLocalOrders] = useState<DispatchOrder[] | null>(null)
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [isCreateOrderOpen, setIsCreateOrderOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const loadQueue = useCallback(() => appServices.orders.getDispatchQueue(), [])
  const loadDriverDirectory = useCallback(() => appServices.drivers.list(), [])
  const queue = useServiceResource('dispatch-queue', loadQueue)
  const driverDirectory = useServiceResource('dispatch-drivers', loadDriverDirectory)
  const orders = localOrders ?? queue.data ?? []
  const selectedOrder = orders.find((order) => order.id === selectedOrderId) ?? orders[0]
  const loadRecommendation = useCallback(() => selectedOrder ? appServices.assignments.getRecommendation(selectedOrder.id) : Promise.resolve(null), [selectedOrder])
  const recommendation = useServiceResource<DispatchRecommendation | null>(`dispatch-recommendation:${selectedOrder?.id ?? 'none'}`, loadRecommendation)
  const selectedRecommendation = recommendation.data
  const recommendedDriver = selectedRecommendation ? driverDirectory.data?.find((driver) => driver.id === selectedRecommendation.driverId) : undefined
  const pendingOrders = orders.filter((order) => order.status === 'unassigned')

  const createOrder = (draft: NewOrderDraft) => {
    const orderNumber = 3600 + orders.length
    const createdOrder: DispatchOrder = {
      id: `DQ-${orderNumber}`, customerName: draft.customerName, priority: draft.priority, status: 'unassigned', requestedLabel: 'Just now', requestedAt: '2026-10-28T14:46:00+05:00', estimatedDeliveryMinutes: 20,
      pickup: { latitude: 0, longitude: 0, label: draft.pickup },
      dropoff: { latitude: 0, longitude: 0, label: draft.dropoff },
    }
    setLocalOrders((current) => [createdOrder, ...(current ?? orders)])
    setSelectedOrderId(createdOrder.id)
    setIsCreateOrderOpen(false)
    setNotice(`Order #${createdOrder.id} was added to the local dispatch queue.`)
  }

  const approveAssignment = () => {
    if (!selectedOrder || selectedOrder.status !== 'unassigned') {
      setNotice('This order has already been assigned and cannot be assigned twice.')
      return
    }
    setLocalOrders((current) => (current ?? orders).map((order) => order.id === selectedOrder.id ? { ...order, status: 'assigned' } : order))
    setNotice(`Driver assignment approved for order #${selectedOrder.id}.`)
  }

  if (queue.loading || driverDirectory.loading || (selectedOrder && (recommendation.loading || recommendation.data?.orderId !== selectedOrder.id))) return <PageLoadingSkeleton rows={2} />
  if (queue.error || driverDirectory.error || recommendation.error) return <ErrorState message={queue.error?.message ?? driverDirectory.error?.message ?? recommendation.error?.message} />
  if (!selectedOrder || !selectedRecommendation || !recommendedDriver) return <ErrorState message="A dispatch recommendation is unavailable for the selected order." />

  return <section aria-labelledby="dispatch-center-title"><header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4"><div><h1 id="dispatch-center-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Dispatch Center</h1><p className="mt-2 text-[13px] text-text-secondary">Review delivery requests and assign the best available driver.</p></div><Button className="!h-[42px]" onClick={() => setIsCreateOrderOpen(true)}><Plus size={16} aria-hidden="true" />Create New Order</Button></header>{notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}<div className="grid gap-[18px] xl:grid-cols-[392px_minmax(0,1fr)]"><PendingDeliveryRequests orders={pendingOrders} selectedOrderId={selectedOrderId ?? undefined} onSelectOrder={setSelectedOrderId} /><RecommendationPanel order={selectedOrder} recommendation={selectedRecommendation} driver={recommendedDriver} isAssigned={selectedOrder.status === 'assigned'} onApprove={approveAssignment} /></div><CreateOrderModal isOpen={isCreateOrderOpen} onClose={() => setIsCreateOrderOpen(false)} onCreate={createOrder} /></section>
}
