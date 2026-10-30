import { useCallback, useState } from 'react'
import { Plus, Search, SlidersHorizontal } from 'lucide-react'
import { CreateOrderModal, type NewOrderDraft } from '../components/dispatch/CreateOrderModal'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { EditOrderModal, type EditableOrderFields } from '../components/orders/EditOrderModal'
import { OrderDetailsPanel } from '../components/orders/OrderDetailsPanel'
import { OrdersTable } from '../components/orders/OrdersTable'
import { Input } from '../components/ui/Input'
import { InlineNotice } from '../components/ui/InlineNotice'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices, activeDataSource } from '../services'
import type { CreateOrderInput } from '../services/contracts'
import type { OperationsOrder, OrderStatus } from '../types/dispatch'

type OrderFilter = OrderStatus | 'all'

export function OrdersPage() {
  const [localOrders, setLocalOrders] = useState<OperationsOrder[] | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('all')
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingOrder, setEditingOrder] = useState<OperationsOrder | null>(null)
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const loadOrders = useCallback(() => appServices.orders.list(), [])
  const orderResource = useServiceResource('operations-orders', loadOrders)
  const orders = localOrders ?? orderResource.data ?? []
  const filteredOrders = orders.filter((order) => (statusFilter === 'all' || order.status === statusFilter) && `${order.id} ${order.customerName} ${order.pickup.label} ${order.dropoff.label}`.toLowerCase().includes(query.toLowerCase()))
  const selectedOrder = orders.find((order) => order.id === selectedOrderId) ?? orders[0]

  const createOrder = (draft: NewOrderDraft) => {
    if (activeDataSource === 'rest') {
      const input: CreateOrderInput = {
        customerName: draft.customerName,
        dropoffLabel: draft.dropoff,
        pickupLabel: draft.pickup,
        priority: draft.priority,
      }
      appServices.orders.create(input).then(() => loadOrders()).then(() => {
        setLocalOrders(null)
        setNotice('Order was created.')
      }).catch((error) => {
        setNotice(`Failed to create order: ${(error as Error).message}`)
      })
      return
    }
    const createdOrder: OperationsOrder = { id: `DQ-${3700 + orders.length}`, customerName: draft.customerName, priority: draft.priority, status: 'unassigned', requestedLabel: 'Just now', updatedLabel: 'New mock request', requestedAt: '2026-10-28T14:48:00+05:00', estimatedDeliveryMinutes: 20, pickup: { latitude: 0, longitude: 0, label: draft.pickup }, dropoff: { latitude: 0, longitude: 0, label: draft.dropoff } }
    setLocalOrders((current) => [createdOrder, ...(current ?? orders)])
    setSelectedOrderId(createdOrder.id)
    setIsCreateOpen(false)
    setNotice(`Order #${createdOrder.id} was created in this local mock workspace.`)
  }
  const saveOrder = (fields: EditableOrderFields) => {
    if (!editingOrder) return
    if (activeDataSource === 'rest') {
      appServices.orders.update(selectedOrder!.id, fields).then(() => loadOrders()).then(() => {
        setLocalOrders(null)
        setNotice(`${fields.customerName}'s order was updated.`)
      }).catch((error) => {
        setNotice(`Failed to update order: ${(error as Error).message}`)
      })
      return
    }
    setLocalOrders((current) => (current ?? orders).map((order) => order.id === editingOrder.id ? { ...order, customerName: fields.customerName, priority: fields.priority, pickup: { ...order.pickup, label: fields.pickup }, dropoff: { ...order.dropoff, label: fields.dropoff }, updatedLabel: 'Edited just now' } : order))
    setEditingOrder(null)
    setNotice(`Order #${editingOrder.id} was updated.`)
  }
  const cancelOrder = () => {
    if (!selectedOrder || selectedOrder.status === 'cancelled' || selectedOrder.status === 'delivered') return
    if (activeDataSource === 'rest') {
      appServices.orders.cancel(selectedOrder.id).then(() => loadOrders()).then(() => {
        setLocalOrders(null)
        setNotice(`Order #${selectedOrder.id} was cancelled.`)
      }).catch((error) => {
        setNotice(`Failed to cancel order: ${(error as Error).message}`)
      })
      return
    }
    setLocalOrders((current) => (current ?? orders).map((order) => order.id === selectedOrder.id ? { ...order, status: 'cancelled', updatedLabel: 'Cancelled just now' } : order))
    setIsCancelOpen(false)
    setNotice(`Order #${selectedOrder.id} was cancelled in this mock workspace.`)
  }

  if (orderResource.loading) return <PageLoadingSkeleton rows={2} />
  if (orderResource.error) return <ErrorState message={orderResource.error.message} />
  if (!selectedOrder) return <EmptyState title="No orders available" description="The mock order service returned no delivery records." />
  return <section aria-labelledby="orders-title"><header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4"><div><h1 id="orders-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Orders</h1><p className="mt-2 text-[13px] text-text-secondary">Search, review, and manage simulated delivery requests.</p></div><Button className="!h-[42px]" onClick={() => setIsCreateOpen(true)}><Plus size={16} aria-hidden="true" />Create New Order</Button></header>{notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}<div className="flex flex-col gap-3 sm:flex-row"><div className="w-full sm:max-w-md"><Input density="compact" value={query} onChange={(event) => setQuery(event.target.value)} startAdornment={<Search size={16} aria-hidden="true" />} placeholder="Search orders, customers, or locations..." aria-label="Search orders" /></div><label className="flex h-[42px] items-center gap-2 rounded-control border border-border-default bg-white px-3 text-xs font-medium text-text-secondary"><SlidersHorizontal size={15} aria-hidden="true" /><span className="sr-only">Filter by order status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as OrderFilter)} className="bg-transparent text-xs font-medium text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><option value="all">All statuses</option><option value="unassigned">Unassigned</option><option value="assigned">Assigned</option><option value="in_transit">In transit</option><option value="delivered">Delivered</option><option value="failed">Failed delivery</option><option value="cancelled">Cancelled</option></select></label></div><div className="mt-[18px] grid gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]"><Card className="overflow-hidden" padding="none"><div className="border-b border-border-default px-5 py-4"><h2 className="text-[16px] font-bold text-text-primary">All Orders</h2><p className="mt-1 text-xs text-text-secondary">{filteredOrders.length} simulated records shown</p></div><div className="px-4 pb-2"><OrdersTable orders={filteredOrders} onSelectOrder={(order) => setSelectedOrderId(order.id)} /></div></Card><OrderDetailsPanel order={selectedOrder} onEdit={() => setEditingOrder(selectedOrder)} onCancel={() => setIsCancelOpen(true)} /></div><CreateOrderModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} onCreate={createOrder} />{editingOrder && <EditOrderModal key={editingOrder.id} isOpen onClose={() => setEditingOrder(null)} onSave={saveOrder} order={editingOrder} />}<Modal title="Cancel this order?" isOpen={isCancelOpen} onClose={() => setIsCancelOpen(false)}><p>This changes the local mock status of order #{selectedOrder.id} to cancelled. No real dispatch action will occur.</p><div className="mt-5 flex flex-wrap justify-end gap-3"><Button variant="secondary" onClick={() => setIsCancelOpen(false)}>Keep order</Button><Button variant="danger" onClick={cancelOrder}>Cancel order</Button></div></Modal></section>
}
