import { browserApiRequest, isRecord } from './browser-api'
import type { CreateOrderInput } from './contracts'
import type { DispatchOrder, DispatchRecommendation, OrderPriority } from '../types/dispatch'

const requiredString = (value: unknown, key: string) => {
  if (typeof value !== 'string') throw new Error(`Invalid dispatch response: ${key}`)
  return value
}

const parseOrder = (value: unknown): DispatchOrder => {
  if (!isRecord(value)) throw new Error('Invalid dispatch order response.')
  const pickup = isRecord(value.pickup) ? value.pickup : null
  const dropoff = isRecord(value.dropoff) ? value.dropoff : null
  const priority = requiredString(value.priority, 'priority')
  const status = requiredString(value.status, 'status')
  if (!['normal', 'high', 'urgent'].includes(priority) || !['unassigned', 'assigned', 'in_transit', 'delivered', 'failed', 'cancelled'].includes(status)) {
    throw new Error('Invalid dispatch order status response.')
  }
  const toPoint = (point: Record<string, unknown> | null) => ({
    label: typeof point?.label === 'string' ? point.label : 'Location unavailable',
    latitude: typeof point?.latitude === 'number' ? point.latitude : 0,
    longitude: typeof point?.longitude === 'number' ? point.longitude : 0,
  })
  const requestedAt = requiredString(value.requestedAt, 'requestedAt')
  return {
    id: requiredString(value.id, 'id'),
    referenceCode: requiredString(value.referenceCode, 'referenceCode'),
    customerName: requiredString(value.customerName, 'customerName'),
    priority: priority as OrderPriority,
    status: status as DispatchOrder['status'],
    requestedAt,
    requestedLabel: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(requestedAt)),
    estimatedDeliveryMinutes: typeof value.estimatedDeliveryMinutes === 'number' ? value.estimatedDeliveryMinutes : 20,
    pickup: toPoint(pickup),
    dropoff: toPoint(dropoff),
  }
}

export const dispatchService = {
  async listPendingOrders() {
    const data = await browserApiRequest('/orders?status=unassigned&page=1&pageSize=100')
    if (!Array.isArray(data)) throw new Error('Invalid dispatch queue response.')
    return data.map(parseOrder)
  },
  async createOrder(input: CreateOrderInput, csrfToken: string) {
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
  async getRecommendation(orderId: string): Promise<DispatchRecommendation> {
    const raw = await browserApiRequest(`/dispatch/orders/${orderId}/recommendation`, { method: 'POST' })
    if (!isRecord(raw) || !Array.isArray(raw.candidates)) throw new Error('Invalid dispatch recommendation response.')
    const candidate = isRecord(raw.candidates[0]) ? raw.candidates[0] : null
    if (!candidate) throw new Error(typeof raw.reason === 'string' ? raw.reason : 'No eligible driver is available.')
    const score = typeof candidate.score === 'number' ? candidate.score : 0
    const reasons = Array.isArray(candidate.reasons) ? candidate.reasons.filter((reason): reason is string => typeof reason === 'string') : []
    return {
      id: `recommendation-${orderId}`,
      orderId,
      driverId: requiredString(candidate.driverId, 'candidate.driverId'),
      compatibilityScore: score,
      heuristicScore: score,
      pickupEtaMinutes: typeof candidate.pickupEtaMinutes === 'number' ? candidate.pickupEtaMinutes : 0,
      factors: reasons.map((reason, index) => ({ id: `${reason}-${index}`, title: reason.replaceAll('_', ' '), detail: 'Passed backend eligibility check.' })),
    }
  },
  async approve(orderId: string, csrfToken: string) {
    const raw = await browserApiRequest(`/dispatch/orders/${orderId}/approve`, { method: 'POST' }, csrfToken)
    const reason = isRecord(raw) && typeof raw.reason === 'string' ? raw.reason : 'The assignment could not be completed.'
    if (!isRecord(raw) || raw.assigned !== true) throw new Error(reason)
    return raw
  },
}
