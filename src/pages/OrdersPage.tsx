import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { CreateOrderModal, type NewOrderDraft } from '../components/dispatch/CreateOrderModal'
import { EditOrderModal, type EditableOrderFields } from '../components/orders/EditOrderModal'
import { OrderDetailsPanel } from '../components/orders/OrderDetailsPanel'
import { OrdersTable } from '../components/orders/OrdersTable'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { FilterDropdown, type FilterDropdownOption } from '../components/ui/FilterDropdown'
import { InlineNotice } from '../components/ui/InlineNotice'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { orderService } from '../services/order-service'
import { shouldRefreshForOrderEvent, subscribeToOrderStatus } from '../services/notification-realtime'
import type { CreateOrderInput, UpdateOrderInput } from '../services/contracts'
import type { OperationsOrder, OrderStatus } from '../types/dispatch'

type OrderFilter = OrderStatus | 'all'

const orderFilterOptions: readonly FilterDropdownOption<OrderFilter>[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'unassigned', label: 'Unassigned', dotClass: 'bg-status-warning' },
  { value: 'assigned', label: 'Assigned', dotClass: 'bg-status-info' },
  { value: 'in_transit', label: 'In transit', dotClass: 'bg-brand-primary' },
  { value: 'delivered', label: 'Delivered', dotClass: 'bg-status-success' },
  { value: 'failed', label: 'Failed delivery', dotClass: 'bg-status-danger' },
  { value: 'cancelled', label: 'Cancelled', dotClass: 'bg-text-placeholder' },
]

export function OrdersPage() {
  const { csrfToken } = useAuth()
  const [orders, setOrders] = useState<OperationsOrder[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<OrderFilter>('all')
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingOrder, setEditingOrder] = useState<OperationsOrder | null>(null)
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [isMutating, setIsMutating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const ordersRef = useRef<OperationsOrder[]>([])

  const handleCloseCreate = useCallback(() => setIsCreateOpen(false), [])
  const handleCloseCancel = useCallback(() => setIsCancelOpen(false), [])
  const handleCloseEdit = useCallback(() => setEditingOrder(null), [])

  const loadOrders = useCallback(async () => {
    const nextOrders = await orderService.list()
    setOrders(nextOrders)
    ordersRef.current = nextOrders
    setSelectedOrderId((current) => current && nextOrders.some((order) => order.id === current) ? current : nextOrders[0]?.id ?? null)
  }, [])

  useEffect(() => {
    let isCurrent = true
    void (async () => {
      try {
        await loadOrders()
      } catch (loadError: unknown) {
        if (isCurrent) setError(loadError instanceof Error ? loadError.message : 'Unable to load orders.')
      } finally {
        if (isCurrent) setIsLoading(false)
      }
    })()
    return () => { isCurrent = false }
  }, [loadOrders])

  useEffect(() => subscribeToOrderStatus((event) => {
    const current = ordersRef.current.find((order) => order.id === event.orderId)
    if (!shouldRefreshForOrderEvent(current?.version, event.version)) return
    void loadOrders().catch((refreshError: unknown) => {
      setError(refreshError instanceof Error ? refreshError.message : 'Order state changed, but refresh failed.')
    })
  }), [loadOrders])

  const selectedOrder = orders.find((order) => order.id === selectedOrderId) ?? null
  const filteredOrders = orders.filter((order) =>
    (statusFilter === 'all' || order.status === statusFilter)
    && `${order.referenceCode ?? order.id} ${order.customerName} ${order.pickup.label} ${order.dropoff.label}`.toLowerCase().includes(query.toLowerCase()),
  )

  const createOrder = async (draft: NewOrderDraft) => {
    if (!csrfToken) {
      setError('Your session is missing its security token. Sign in again.')
      return
    }
    const input: CreateOrderInput = { customerName: draft.customerName, dropoffLabel: draft.dropoff, dropoffLatitude: draft.dropoffLatitude, dropoffLongitude: draft.dropoffLongitude, pickupLabel: draft.pickup, pickupLatitude: draft.pickupLatitude, pickupLongitude: draft.pickupLongitude, priority: draft.priority }
    setIsMutating(true)
    setError(null)
    try {
      const created = await orderService.create(input, csrfToken)
      await loadOrders()
      setSelectedOrderId(created.id)
      setIsCreateOpen(false)
      setNotice(`Order #${created.referenceCode ?? created.id} was saved to the backend.`)
    } catch (mutationError: unknown) {
      setError(mutationError instanceof Error ? mutationError.message : 'Unable to create the order.')
    } finally {
      setIsMutating(false)
    }
  }

  const saveOrder = async (fields: EditableOrderFields) => {
    if (!editingOrder || !csrfToken) {
      setError('Your session is missing its security token. Sign in again.')
      return
    }
    const input: UpdateOrderInput = { customerName: fields.customerName, dropoffLabel: fields.dropoff, pickupLabel: fields.pickup, priority: fields.priority }
    setIsMutating(true)
    setError(null)
    try {
      await orderService.update(editingOrder, input, csrfToken)
      await loadOrders()
      setEditingOrder(null)
      setNotice(`${fields.customerName}'s order was updated on the backend.`)
    } catch (mutationError: unknown) {
      setError(mutationError instanceof Error ? mutationError.message : 'Unable to update the order.')
    } finally {
      setIsMutating(false)
    }
  }

  const cancelOrder = async () => {
    if (!selectedOrder || !csrfToken) return
    setIsMutating(true)
    setError(null)
    try {
      await orderService.cancel(selectedOrder, csrfToken)
      await loadOrders()
      setIsCancelOpen(false)
      setNotice(`Order #${selectedOrder.referenceCode ?? selectedOrder.id} was cancelled.`)
    } catch (mutationError: unknown) {
      setError(mutationError instanceof Error ? mutationError.message : 'Unable to cancel the order.')
    } finally {
      setIsMutating(false)
    }
  }

  if (isLoading) return <PageLoadingSkeleton rows={2} />
  if (error && orders.length === 0) return <ErrorState message={error} />

  return (
    <section aria-labelledby="orders-title">
      <header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4">
        <div>
          <h1 id="orders-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Orders</h1>
          <p className="mt-2 text-[13px] text-text-secondary">Review and manage backend delivery records.</p>
        </div>
        <Button className="!h-[42px]" onClick={() => setIsCreateOpen(true)} disabled={isMutating}>
          <Plus size={16} aria-hidden="true" />
          Create New Order
        </Button>
      </header>
      {error && <InlineNotice tone="danger" onDismiss={() => setError(null)}>{error}</InlineNotice>}
      {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full sm:max-w-md">
          <Input
            density="compact"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            startAdornment={<Search size={16} aria-hidden="true" />}
            placeholder="Search orders, customers, or locations..."
            aria-label="Search orders"
          />
        </div>
        <FilterDropdown<OrderFilter>
          value={statusFilter}
          onChange={setStatusFilter}
          options={orderFilterOptions}
          label="Filter orders by status"
          menuTitle="Filter by status"
        />
      </div>
      <div className="mt-[18px] grid gap-[18px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden" padding="none">
          <div className="border-b border-border-default px-5 py-4">
            <h2 className="text-[16px] font-bold text-text-primary">All Orders</h2>
            <p className="mt-1 text-xs text-text-secondary">{filteredOrders.length} backend records shown</p>
          </div>
          <div className="px-4 pb-2">
            <OrdersTable orders={filteredOrders} onSelectOrder={(order) => setSelectedOrderId(order.id)} />
          </div>
        </Card>
        {selectedOrder ? (
          <OrderDetailsPanel
            order={selectedOrder}
            onEdit={() => setEditingOrder(selectedOrder)}
            onCancel={() => setIsCancelOpen(true)}
          />
        ) : (
          <EmptyState title="No orders available" description="Create an order or adjust the current filters." />
        )}
      </div>
      <CreateOrderModal
        isOpen={isCreateOpen}
        onClose={handleCloseCreate}
        onCreate={(draft) => { void createOrder(draft) }}
      />
      {editingOrder && (
        <EditOrderModal
          key={editingOrder.id}
          isOpen
          onClose={handleCloseEdit}
          onSave={(fields) => { void saveOrder(fields) }}
          order={editingOrder}
        />
      )}
      {selectedOrder && (
        <Modal title="Cancel this order?" isOpen={isCancelOpen} onClose={handleCloseCancel}>
          <p>This permanently changes order #{selectedOrder.referenceCode ?? selectedOrder.id} to cancelled on the backend.</p>
          <div className="mt-5 flex justify-end gap-3">
            <Button variant="secondary" onClick={handleCloseCancel} disabled={isMutating}>
              Keep order
            </Button>
            <Button variant="danger" onClick={() => { void cancelOrder() }} disabled={isMutating}>
              Cancel order
            </Button>
          </div>
        </Modal>
      )}
    </section>
  )
}
