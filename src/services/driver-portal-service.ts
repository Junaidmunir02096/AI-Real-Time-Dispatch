import { browserApiRequest, isRecord } from './browser-api'

export interface DriverGpsLocation {
  accuracyMeters: number | null
  latitude: number
  longitude: number
  receivedAt: string
  recordedAt: string
}

export interface DriverPortalOrder {
  assignmentId: string
  assignmentStatus: string
  customerName: string
  dropoff: { label: string; latitude: number | null; longitude: number | null }
  estimatedDeliveryMinutes: number
  id: string
  pickup: { label: string; latitude: number | null; longitude: number | null }
  priority: 'normal' | 'high' | 'urgent'
  referenceCode: string
  requestedAt: string
  status: 'assigned' | 'in_transit' | 'delivered' | 'cancelled' | 'unassigned'
  version: number
}

export interface DriverPortalData {
  driver: {
    currentLocation: DriverGpsLocation | null
    id: string
    isActive: boolean
    isOnDuty: boolean
    name: string
    referenceCode: string
    status: 'available' | 'on_trip' | 'offline'
    vehicleLabel: string
    vehicleType: string
  }
  orders: readonly DriverPortalOrder[]
}

const requiredString = (record: Record<string, unknown>, key: string) => {
  const value = record[key]
  if (typeof value !== 'string') throw new Error(`Invalid driver portal response: ${key}`)
  return value
}

const nullableNumber = (value: unknown) => value === null ? null : typeof value === 'number' ? value : null

const parseLocation = (value: unknown): DriverGpsLocation | null => {
  if (value === null) return null
  if (!isRecord(value) || typeof value.latitude !== 'number' || typeof value.longitude !== 'number') throw new Error('Invalid GPS location response.')
  return {
    accuracyMeters: nullableNumber(value.accuracyMeters),
    latitude: value.latitude,
    longitude: value.longitude,
    receivedAt: requiredString(value, 'receivedAt'),
    recordedAt: requiredString(value, 'recordedAt'),
  }
}

const parsePoint = (value: unknown) => {
  if (!isRecord(value)) throw new Error('Invalid order location response.')
  return {
    label: requiredString(value, 'label'),
    latitude: nullableNumber(value.latitude),
    longitude: nullableNumber(value.longitude),
  }
}

const parseOrder = (value: unknown): DriverPortalOrder => {
  if (!isRecord(value) || typeof value.version !== 'number' || typeof value.estimatedDeliveryMinutes !== 'number') throw new Error('Invalid driver order response.')
  const priority = requiredString(value, 'priority')
  const status = requiredString(value, 'status')
  if (!['normal', 'high', 'urgent'].includes(priority) || !['assigned', 'in_transit', 'delivered', 'cancelled', 'unassigned'].includes(status)) {
    throw new Error('Invalid driver order state response.')
  }
  return {
    assignmentId: requiredString(value, 'assignmentId'),
    assignmentStatus: requiredString(value, 'assignmentStatus'),
    customerName: requiredString(value, 'customerName'),
    dropoff: parsePoint(value.dropoff),
    estimatedDeliveryMinutes: value.estimatedDeliveryMinutes,
    id: requiredString(value, 'id'),
    pickup: parsePoint(value.pickup),
    priority: priority as DriverPortalOrder['priority'],
    referenceCode: requiredString(value, 'referenceCode'),
    requestedAt: requiredString(value, 'requestedAt'),
    status: status as DriverPortalOrder['status'],
    version: value.version,
  }
}

const parsePortal = (value: unknown): DriverPortalData => {
  if (!isRecord(value) || !isRecord(value.driver) || !Array.isArray(value.orders)) throw new Error('Invalid driver portal response.')
  const status = requiredString(value.driver, 'status')
  if (!['available', 'on_trip', 'offline'].includes(status)) throw new Error('Invalid driver status response.')
  return {
    driver: {
      currentLocation: parseLocation(value.driver.currentLocation),
      id: requiredString(value.driver, 'id'),
      isActive: value.driver.isActive === true,
      isOnDuty: value.driver.isOnDuty === true,
      name: requiredString(value.driver, 'name'),
      referenceCode: requiredString(value.driver, 'referenceCode'),
      status: status as DriverPortalData['driver']['status'],
      vehicleLabel: requiredString(value.driver, 'vehicleLabel'),
      vehicleType: requiredString(value.driver, 'vehicleType'),
    },
    orders: value.orders.map(parseOrder),
  }
}

export const driverPortalService = {
  async get(): Promise<DriverPortalData> {
    return parsePortal(await browserApiRequest('/driver/me'))
  },
  async startDuty(csrfToken: string) {
    return browserApiRequest('/driver/duty/start', { method: 'POST' }, csrfToken)
  },
  async endDuty(csrfToken: string) {
    return browserApiRequest('/driver/duty/end', { method: 'POST' }, csrfToken)
  },
  async sendLocation(csrfToken: string, position: GeolocationPosition) {
    return parseLocation(await browserApiRequest('/driver/location', {
      method: 'POST',
      body: JSON.stringify({
        accuracyMeters: position.coords.accuracy,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        recordedAt: new Date(position.timestamp).toISOString(),
      }),
    }, csrfToken))
  },
  async updateOrderStatus(csrfToken: string, order: DriverPortalOrder, status: 'in_transit' | 'delivered') {
    await browserApiRequest(`/driver/orders/${encodeURIComponent(order.id)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, version: order.version }),
    }, csrfToken)
  },
}
