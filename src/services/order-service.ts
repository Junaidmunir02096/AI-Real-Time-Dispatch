import { browserApiRequest, isRecord } from './browser-api'
import type { CreateOrderInput, UpdateOrderInput } from './contracts'
import type { OperationsOrder, OrderPriority, OrderStatus } from '../types/dispatch'

const requiredString = (value: unknown, key: string) => {
  if (typeof value !== 'string') throw new Error(`Invalid order response: ${key}`)
  return value
}

const parseOrder = (value: unknown): OperationsOrder => {
  if (!isRecord(value) || !isRecord(value.pickup) || !isRecord(value.dropoff) || typeof value.version !== 'number') {
    throw new Error('Invalid order response.')
  }
  const priority = requiredString(value.priority, 'priority')
  const status = requiredString(value.status, 'status')
  if (!['normal', 'high', 'urgent'].includes(priority) || !['unassigned', 'assigned', 'in_transit', 'delivered', 'failed', 'cancelled'].includes(status)) {
    throw new Error('Invalid order state response.')
  }
  const requestedAt = requiredString(value.requestedAt, 'requestedAt')
  const parsePoint = (point: Record<string, unknown>) => ({
    label: requiredString(point.label, 'location.label'),
    latitude: typeof point.latitude === 'number' ? point.latitude : 0,
    longitude: typeof point.longitude === 'number' ? point.longitude : 0,
  })
  const assignedDriver = isRecord(value.assignedDriver) ? {
    id: requiredString(value.assignedDriver.id, 'assignedDriver.id'),
    name: requiredString(value.assignedDriver.name, 'assignedDriver.name'),
  } : null
  const proof = isRecord(value.deliveryProof) ? {
    completedAt: requiredString(value.deliveryProof.completedAt, 'deliveryProof.completedAt'),
    hasPhoto: value.deliveryProof.hasPhoto === true,
    hasSignature: value.deliveryProof.hasSignature === true,
    notes: typeof value.deliveryProof.notes === 'string' ? value.deliveryProof.notes : null,
    recipientName: requiredString(value.deliveryProof.recipientName, 'deliveryProof.recipientName'),
  } : null
  const exceptions = Array.isArray(value.deliveryExceptions) ? value.deliveryExceptions.filter(isRecord).map((exception) => ({
    createdAt: requiredString(exception.createdAt, 'deliveryException.createdAt'),
    id: requiredString(exception.id, 'deliveryException.id'),
    notes: typeof exception.notes === 'string' ? exception.notes : null,
    reason: requiredString(exception.reason, 'deliveryException.reason'),
    resolvedAt: typeof exception.resolvedAt === 'string' ? exception.resolvedAt : null,
    retryScheduledAt: typeof exception.retryScheduledAt === 'string' ? exception.retryScheduledAt : null,
  })) : []
  return {
    id: requiredString(value.id, 'id'),
    version: value.version,
    referenceCode: requiredString(value.referenceCode, 'referenceCode'),
    customerName: requiredString(value.customerName, 'customerName'),
    pickup: parsePoint(value.pickup),
    dropoff: parsePoint(value.dropoff),
    priority: priority as OrderPriority,
    status: status as OrderStatus,
    requestedAt,
    requestedLabel: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(requestedAt)),
    estimatedDeliveryMinutes: typeof value.estimatedDeliveryMinutes === 'number' ? value.estimatedDeliveryMinutes : 0,
    assignedDriverName: assignedDriver?.name,
    deliveryProof: proof,
    deliveryExceptions: exceptions,
    updatedLabel: typeof value.updatedAt === 'string'
      ? `Updated ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value.updatedAt))}`
      : 'Updated recently',
  }
}

const parseList = (value: unknown) => {
  if (!Array.isArray(value)) throw new Error('Invalid orders list response.')
  return value.map(parseOrder)
}

export const orderService = {
  async list() {
    return parseList(await browserApiRequest('/orders?page=1&pageSize=100&sortBy=updatedAt&sortOrder=desc'))
  },
  async create(input: CreateOrderInput, csrfToken: string) {
    const raw = await browserApiRequest('/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: input.customerName,
        priority: input.priority,
        estimatedDeliveryMinutes: 20,
        pickup: {
          label: input.pickupLabel,
          ...(input.pickupLatitude !== undefined && { latitude: input.pickupLatitude }),
          ...(input.pickupLongitude !== undefined && { longitude: input.pickupLongitude }),
        },
        dropoff: {
          label: input.dropoffLabel,
          ...(input.dropoffLatitude !== undefined && { latitude: input.dropoffLatitude }),
          ...(input.dropoffLongitude !== undefined && { longitude: input.dropoffLongitude }),
        },
      }),
    }, csrfToken)
    return parseOrder(raw)
  },
  async update(order: OperationsOrder, input: UpdateOrderInput, csrfToken: string) {
    const raw = await browserApiRequest(`/orders/${encodeURIComponent(order.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        customerName: input.customerName,
        priority: input.priority,
        pickup: input.pickupLabel ? { label: input.pickupLabel } : undefined,
        dropoff: input.dropoffLabel ? { label: input.dropoffLabel } : undefined,
        version: order.version,
      }),
    }, csrfToken)
    return parseOrder(raw)
  },
  async cancel(order: OperationsOrder, csrfToken: string) {
    const raw = await browserApiRequest(`/orders/${encodeURIComponent(order.id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Cancelled by dispatcher.', version: order.version }),
    }, csrfToken)
    return parseOrder(raw)
  },
}
