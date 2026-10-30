export interface RouteCoordinate {
  latitude: number
  longitude: number
}

export interface RouteOrderInput {
  assignmentId: string
  dropoff: RouteCoordinate | null
  dropoffLabel: string
  orderId: string
  pickup: RouteCoordinate | null
  pickupLabel: string
  promisedDeliveryAt: Date | null
  referenceCode: string
  status: 'assigned' | 'in_transit'
}

export interface RouteOrigin extends RouteCoordinate {
  label: string
}

export interface RouteStopRecommendation extends RouteCoordinate {
  assignmentId: string
  deadlineAt: Date | null
  etaMinutes: number
  kind: 'pickup' | 'dropoff'
  label: string
  orderId: string
  referenceCode: string
  sequence: number
}

export interface RouteOptimizationResult {
  deadlineViolationCount: number
  distanceKm: number
  durationMinutes: number
  stops: readonly RouteStopRecommendation[]
}

const EARTH_RADIUS_KM = 6371
const FALLBACK_SPEED_KMH = 30

export class RouteOptimizationError extends Error {
  readonly code: 'INVALID_COORDINATES' | 'CAPACITY_CONSTRAINT' | 'PRECEDENCE_CONSTRAINT' | 'NO_STOPS'

  constructor(code: RouteOptimizationError['code'], message: string) {
    super(message)
    this.name = 'RouteOptimizationError'
    this.code = code
  }
}

function isValidCoordinate(value: RouteCoordinate | null): value is RouteCoordinate {
  return value !== null
    && Number.isFinite(value.latitude)
    && Number.isFinite(value.longitude)
    && value.latitude >= -90
    && value.latitude <= 90
    && value.longitude >= -180
    && value.longitude <= 180
}

function distanceKm(from: RouteCoordinate, to: RouteCoordinate) {
  const latitudeDelta = (to.latitude - from.latitude) * Math.PI / 180
  const longitudeDelta = (to.longitude - from.longitude) * Math.PI / 180
  const fromLatitude = from.latitude * Math.PI / 180
  const toLatitude = to.latitude * Math.PI / 180
  const haversine = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(longitudeDelta / 2) ** 2
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
}

interface TravelEstimate {
  distanceKm: number
  durationMinutes: number
}

function buildTravelTimeMatrix(origin: RouteOrigin, orders: readonly RouteOrderInput[]) {
  const points = [
    { key: 'origin', coordinate: origin },
    ...orders.flatMap((order) => [
      ...(order.status === 'assigned' && order.pickup ? [{ key: `${order.orderId}:pickup`, coordinate: order.pickup }] : []),
      { key: `${order.orderId}:dropoff`, coordinate: order.dropoff as RouteCoordinate },
    ]),
  ]
  const matrix = new Map<string, Map<string, TravelEstimate>>()
  for (const from of points) {
    const row = new Map<string, TravelEstimate>()
    for (const to of points) {
      const distance = distanceKm(from.coordinate, to.coordinate)
      row.set(to.key, { distanceKm: distance, durationMinutes: Math.max(1, Math.ceil(distance / FALLBACK_SPEED_KMH * 60)) })
    }
    matrix.set(from.key, row)
  }
  return matrix
}

export function optimizeRoute(origin: RouteOrigin, orders: readonly RouteOrderInput[], capacity: number, now = new Date()): RouteOptimizationResult {
  if (!isValidCoordinate(origin) || orders.some((order) => !isValidCoordinate(order.dropoff) || (order.status === 'assigned' && !isValidCoordinate(order.pickup)))) {
    throw new RouteOptimizationError('INVALID_COORDINATES', 'Every route origin and required pickup/drop-off coordinate must be valid.')
  }
  if (orders.length === 0) throw new RouteOptimizationError('NO_STOPS', 'The driver has no active deliveries to optimize.')
  if (!Number.isInteger(capacity) || capacity < 1 || orders.length > capacity) {
    throw new RouteOptimizationError('CAPACITY_CONSTRAINT', 'The active delivery set exceeds the driver capacity.')
  }
  const travelTimeMatrix = buildTravelTimeMatrix(origin, orders)

  const pending = new Map<string, { order: RouteOrderInput; pickupPending: boolean }>()
  for (const order of orders) pending.set(order.orderId, { order, pickupPending: order.status === 'assigned' })

  let currentKey = 'origin'
  let elapsedMinutes = 0
  let load = orders.filter((order) => order.status === 'in_transit').length
  let totalDistance = 0
  const stops: RouteStopRecommendation[] = []

  while (pending.size > 0) {
    const candidates = [...pending.values()].filter(({ pickupPending }) => {
      if (!pickupPending) return true
      return load < capacity
    })
    if (candidates.length === 0) throw new RouteOptimizationError('PRECEDENCE_CONSTRAINT', 'No feasible next stop satisfies pickup precedence and vehicle capacity.')

    candidates.sort((left, right) => {
      const leftDeadline = left.order.promisedDeliveryAt?.getTime() ?? Number.MAX_SAFE_INTEGER
      const rightDeadline = right.order.promisedDeliveryAt?.getTime() ?? Number.MAX_SAFE_INTEGER
      if (leftDeadline !== rightDeadline) return leftDeadline - rightDeadline
      const leftKey = `${left.order.orderId}:${left.pickupPending ? 'pickup' : 'dropoff'}`
      const rightKey = `${right.order.orderId}:${right.pickupPending ? 'pickup' : 'dropoff'}`
      return (travelTimeMatrix.get(currentKey)?.get(leftKey)?.durationMinutes ?? Number.MAX_SAFE_INTEGER) - (travelTimeMatrix.get(currentKey)?.get(rightKey)?.durationMinutes ?? Number.MAX_SAFE_INTEGER)
    })

    const next = candidates[0]
    if (next === undefined) throw new RouteOptimizationError('PRECEDENCE_CONSTRAINT', 'No feasible next stop satisfies pickup precedence and vehicle capacity.')
    const isPickup = next.pickupPending
    const point = (isPickup ? next.order.pickup : next.order.dropoff) as RouteCoordinate
    const nextKey = `${next.order.orderId}:${isPickup ? 'pickup' : 'dropoff'}`
    const estimate = travelTimeMatrix.get(currentKey)?.get(nextKey)
    if (!estimate) throw new RouteOptimizationError('INVALID_COORDINATES', 'The travel-time matrix could not represent a required route leg.')
    const legDistance = estimate.distanceKm
    const legMinutes = estimate.durationMinutes
    elapsedMinutes += legMinutes
    totalDistance += legDistance
    const deadlineAt = next.order.promisedDeliveryAt
    stops.push({
      assignmentId: next.order.assignmentId,
      deadlineAt,
      etaMinutes: elapsedMinutes,
      kind: isPickup ? 'pickup' : 'dropoff',
      label: isPickup ? next.order.pickupLabel : next.order.dropoffLabel,
      latitude: point.latitude,
      longitude: point.longitude,
      orderId: next.order.orderId,
      referenceCode: next.order.referenceCode,
      sequence: stops.length + 1,
    })
    currentKey = nextKey
    if (isPickup) {
      load += 1
      next.pickupPending = false
    } else {
      load -= 1
      pending.delete(next.order.orderId)
    }
  }

  const deadlineViolationCount = stops.filter((stop) => stop.kind === 'dropoff' && stop.deadlineAt !== null && new Date(now.getTime() + stop.etaMinutes * 60_000) > stop.deadlineAt).length
  return {
    deadlineViolationCount,
    distanceKm: Number(totalDistance.toFixed(2)),
    durationMinutes: elapsedMinutes,
    stops,
  }
}
