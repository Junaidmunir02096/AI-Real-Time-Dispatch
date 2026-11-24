import { describePolicyReason } from '../lib/dispatch-policy'
import { browserApiRequest, isRecord } from './browser-api'
import type { CreateOrderInput } from './contracts'
import type {
  DispatchIneligibleDriver,
  DispatchOrder,
  DispatchPolicyCandidate,
  DispatchPolicyRanking,
  DispatchPolicyVersion,
  DispatchRecommendation,
  OrderPriority,
} from '../types/dispatch'

const requiredString = (value: unknown, key: string) => {
  if (typeof value !== 'string') throw new Error(`Invalid dispatch response: ${key}`)
  return value
}

const requiredNumber = (value: unknown, key: string) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Invalid dispatch response: ${key}`)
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
    ...(typeof value.version === 'number' && { version: value.version }),
  }
}

const policyVersions: readonly DispatchPolicyVersion[] = ['nearest-eligible-v1', 'workload-aware-v1']

const isPolicyVersion = (value: string): value is DispatchPolicyVersion => policyVersions.includes(value as DispatchPolicyVersion)

const parsePolicyCandidate = (value: unknown): DispatchPolicyCandidate => {
  if (!isRecord(value)) throw new Error('Invalid dispatch policy candidate response.')
  return {
    driverId: requiredString(value.driverId, 'policy candidate driverId'),
    driverName: requiredString(value.driverName, 'policy candidate driverName'),
    pickupEtaMinutes: requiredNumber(value.pickupEtaMinutes, 'policy candidate pickupEtaMinutes'),
    activeOrderCount: requiredNumber(value.activeOrderCount, 'policy candidate activeOrderCount'),
    capacity: requiredNumber(value.capacity, 'policy candidate capacity'),
    distanceKm: requiredNumber(value.distanceKm, 'policy candidate distanceKm'),
    locationAgeSeconds: requiredNumber(value.locationAgeSeconds, 'policy candidate locationAgeSeconds'),
    score: requiredNumber(value.score, 'policy candidate score'),
    reasons: Array.isArray(value.reasons) ? value.reasons.filter((reason): reason is string => typeof reason === 'string') : [],
  }
}

const parsePolicyRanking = (value: unknown, key: string): DispatchPolicyRanking => {
  if (!isRecord(value)) throw new Error(`Invalid dispatch response: ${key}`)
  const policyVersion = requiredString(value.policyVersion, `${key}.policyVersion`)
  if (!isPolicyVersion(policyVersion)) throw new Error(`Invalid dispatch response: ${key}.policyVersion`)
  if (!Array.isArray(value.candidates)) throw new Error(`Invalid dispatch response: ${key}.candidates`)
  return {
    policyVersion,
    policyLabel: requiredString(value.policyLabel, `${key}.policyLabel`),
    candidates: value.candidates.map(parsePolicyCandidate),
  }
}

const parseIneligibleDriver = (value: unknown): DispatchIneligibleDriver => {
  if (!isRecord(value)) throw new Error('Invalid dispatch ineligible driver response.')
  return {
    driverId: requiredString(value.driverId, 'ineligible driver driverId'),
    driverName: requiredString(value.driverName, 'ineligible driver driverName'),
    reasons: Array.isArray(value.reasons) ? value.reasons.filter((reason): reason is string => typeof reason === 'string') : [],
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
    if (!isRecord(raw) || !isRecord(raw.policies)) throw new Error('Invalid dispatch recommendation response.')
    const policies = {
      nearestEligible: parsePolicyRanking(raw.policies.nearestEligible, 'policies.nearestEligible'),
      workloadAware: parsePolicyRanking(raw.policies.workloadAware, 'policies.workloadAware'),
    }
    const candidate = policies.workloadAware.candidates[0]
    if (!candidate) throw new Error(typeof raw.reason === 'string' ? raw.reason : 'No eligible driver is available.')
    const factors = candidate.reasons.map((reason, index) => {
      const descriptor = describePolicyReason(reason)
      return { id: `${reason}-${index}`, title: descriptor.title, detail: descriptor.detail }
    })
    return {
      id: `recommendation-${orderId}`,
      orderId,
      driverId: candidate.driverId,
      compatibilityScore: candidate.score,
      heuristicScore: candidate.score,
      pickupEtaMinutes: candidate.pickupEtaMinutes,
      factors,
      policies,
      ineligibleDrivers: Array.isArray(raw.ineligibleDrivers) ? raw.ineligibleDrivers.map(parseIneligibleDriver) : [],
    }
  },
  async approve(orderId: string, csrfToken: string) {
    const raw = await browserApiRequest(`/dispatch/orders/${orderId}/approve`, { method: 'POST' }, csrfToken)
    const reason = isRecord(raw) && typeof raw.reason === 'string' ? raw.reason : 'The assignment could not be completed.'
    if (!isRecord(raw) || raw.assigned !== true) throw new Error(reason)
    return raw
  },
}
