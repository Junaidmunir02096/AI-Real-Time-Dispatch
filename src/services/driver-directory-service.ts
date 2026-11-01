import { browserApiRequest, isRecord } from './browser-api'
import type { CreateDriverInput, UpdateDriverInput } from './contracts'
import type { FleetDriver } from '../types/dispatch'

export type CreatedDriver = FleetDriver & { invitationToken: string; invitationExpiresAt: string }

const requiredString = (value: unknown, key: string) => {
  if (typeof value !== 'string') throw new Error(`Invalid driver response: ${key}`)
  return value
}

const parseDriver = (value: unknown): FleetDriver => {
  if (!isRecord(value)) throw new Error('Invalid driver response.')
  const status = requiredString(value.status, 'status')
  if (!['available', 'on_trip', 'offline'].includes(status)) throw new Error('Invalid driver status response.')
  const location = isRecord(value.currentLocation) ? value.currentLocation : null
  return {
    id: requiredString(value.id, 'id'),
    name: requiredString(value.name, 'name'),
    initials: requiredString(value.initials, 'initials'),
    status: status as FleetDriver['status'],
    activeOrderCount: typeof value.activeOrderCount === 'number' ? value.activeOrderCount : 0,
    capacity: typeof value.capacity === 'number' ? value.capacity : 1,
    deliveriesToday: typeof value.deliveriesToday === 'number' ? value.deliveriesToday : 0,
    rating: typeof value.rating === 'number' ? value.rating : 0,
    vehicleLabel: requiredString(value.vehicleLabel, 'vehicleLabel'),
    vehicleType: requiredString(value.vehicleType, 'vehicleType'),
    currentOrderId: typeof value.currentOrderId === 'string' ? value.currentOrderId : undefined,
    currentLocation: location && typeof location.latitude === 'number' && typeof location.longitude === 'number'
      ? { latitude: location.latitude, longitude: location.longitude, label: typeof location.label === 'string' ? location.label : 'GPS location' }
      : { latitude: 0, longitude: 0, label: 'No GPS location received' },
    isOnDuty: value.isOnDuty === true,
    version: typeof value.version === 'number' ? value.version : undefined,
    locationRecordedAt: location && typeof location.recordedAt === 'string' ? location.recordedAt : null,
    locationStatus: location ? 'online' : 'offline',
    accountEmail: typeof value.accountEmail === 'string' ? value.accountEmail : undefined,
    accountStatus: value.accountStatus === 'invited' || value.accountStatus === 'active' ? value.accountStatus : undefined,
  }
}

export const driverDirectoryService = {
  async list() {
    const data = await browserApiRequest('/drivers')
    if (!isRecord(data) || !Array.isArray(data.items)) throw new Error('Invalid driver list response.')
    return data.items.map(parseDriver)
  },
  async create(input: CreateDriverInput, csrfToken: string): Promise<CreatedDriver> {
    const raw = await browserApiRequest('/drivers', { method: 'POST', body: JSON.stringify(input) }, csrfToken)
    if (!isRecord(raw) || typeof raw.invitationToken !== 'string' || typeof raw.invitationExpiresAt !== 'string') {
      throw new Error('Driver was created, but the invitation response was invalid.')
    }
    return { ...parseDriver(raw), invitationToken: raw.invitationToken, invitationExpiresAt: raw.invitationExpiresAt }
  },
  async update(driverId: string, input: UpdateDriverInput, version: number, csrfToken: string) {
    const { email: _email, ...profile } = input
    const data = await browserApiRequest(`/drivers/${driverId}`, { method: 'PATCH', body: JSON.stringify({ ...profile, version }) }, csrfToken)
    return parseDriver(data)
  },
}
