import { io, type Socket } from 'socket.io-client'
import { environment } from '../config/environment'
import type { FleetDriver, FleetMapMarker } from '../types/dispatch'
import { browserApiRequest, isRecord } from './browser-api'

export type LocationConnectionStatus = 'connected' | 'connecting' | 'disconnected'
export type DriverLocationStatus = 'online' | 'stale' | 'offline'

export interface LiveFleetDriver extends FleetDriver {
  isOnDuty: boolean
  locationRecordedAt: string | null
  locationStatus: DriverLocationStatus
}

export interface LiveFleetSnapshot {
  drivers: readonly LiveFleetDriver[]
  generatedAt: string
  markers: readonly FleetMapMarker[]
  staleAfterSeconds: number
}

interface ServerEvents {
  'driver:duty.updated': (event: unknown) => void
  'driver:location.updated': (event: unknown) => void
  'order:status.updated': (event: unknown) => void
}

const requiredString = (record: Record<string, unknown>, key: string) => {
  const value = record[key]
  if (typeof value !== 'string') throw new Error(`Invalid fleet response: ${key}`)
  return value
}

const positionMarkers = (drivers: readonly LiveFleetDriver[]): FleetMapMarker[] => {
  const located = drivers.filter((driver) => driver.locationRecordedAt !== null)
  if (located.length === 0) return []
  const latitudes = located.map((driver) => driver.currentLocation.latitude)
  const longitudes = located.map((driver) => driver.currentLocation.longitude)
  const minLatitude = Math.min(...latitudes)
  const maxLatitude = Math.max(...latitudes)
  const minLongitude = Math.min(...longitudes)
  const maxLongitude = Math.max(...longitudes)
  const latitudeRange = Math.max(maxLatitude - minLatitude, 0.001)
  const longitudeRange = Math.max(maxLongitude - minLongitude, 0.001)

  return located.map((driver) => ({
    id: `gps-${driver.id}`,
    driverId: driver.id,
    label: driver.name,
    status: driver.status,
    tone: driver.locationStatus === 'online' ? 'success' : driver.locationStatus === 'stale' ? 'warning' : 'brand',
    x: 10 + ((driver.currentLocation.longitude - minLongitude) / longitudeRange) * 80,
    y: 90 - ((driver.currentLocation.latitude - minLatitude) / latitudeRange) * 80,
  }))
}

const parseSnapshot = (value: unknown): LiveFleetSnapshot => {
  if (!isRecord(value) || !Array.isArray(value.drivers) || typeof value.staleAfterSeconds !== 'number') throw new Error('Invalid live fleet response.')
  const drivers = value.drivers.map((item): LiveFleetDriver => {
    if (!isRecord(item)) throw new Error('Invalid live fleet driver response.')
    const locationStatus = requiredString(item, 'locationStatus')
    const status = requiredString(item, 'status')
    if (!['online', 'stale', 'offline'].includes(locationStatus) || !['available', 'on_trip', 'offline'].includes(status)) throw new Error('Invalid fleet status response.')
    const location = item.currentLocation
    const hasLocation = isRecord(location) && typeof location.latitude === 'number' && typeof location.longitude === 'number'
    return {
      id: requiredString(item, 'id'),
      name: requiredString(item, 'name'),
      initials: requiredString(item, 'initials'),
      status: status as LiveFleetDriver['status'],
      activeOrderCount: typeof item.activeOrderCount === 'number' ? item.activeOrderCount : 0,
      capacity: typeof item.capacity === 'number' ? item.capacity : 1,
      deliveriesToday: 0,
      rating: typeof item.rating === 'number' ? item.rating : 0,
      vehicleLabel: requiredString(item, 'vehicleLabel'),
      vehicleType: requiredString(item, 'vehicleType'),
      currentOrderId: typeof item.currentOrderId === 'string' ? item.currentOrderId : undefined,
      currentLocation: hasLocation ? {
        latitude: location.latitude as number,
        longitude: location.longitude as number,
        label: typeof location.label === 'string' && location.label ? location.label : `${(location.latitude as number).toFixed(5)}, ${(location.longitude as number).toFixed(5)}`,
      } : { latitude: 0, longitude: 0, label: 'No GPS location received' },
      isOnDuty: item.isOnDuty === true,
      locationRecordedAt: hasLocation && typeof location.recordedAt === 'string' ? location.recordedAt : null,
      locationStatus: locationStatus as DriverLocationStatus,
    }
  })
  return {
    drivers,
    generatedAt: requiredString(value, 'generatedAt'),
    markers: positionMarkers(drivers),
    staleAfterSeconds: value.staleAfterSeconds,
  }
}

export const liveTrackingService = {
  async getSnapshot() {
    return parseSnapshot(await browserApiRequest('/tracking/fleet'))
  },
  subscribe(onChange: () => void, onStatus: (status: LocationConnectionStatus) => void) {
    const socket: Socket<ServerEvents> = io(environment.socketUrl, {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 500,
      reconnectionDelayMax: 10_000,
      timeout: 10_000,
    })
    onStatus('connecting')
    socket.on('connect', () => onStatus('connected'))
    socket.on('disconnect', () => onStatus('disconnected'))
    socket.on('connect_error', () => onStatus('disconnected'))
    socket.on('driver:location.updated', onChange)
    socket.on('driver:duty.updated', onChange)
    socket.on('order:status.updated', onChange)
    return () => socket.disconnect()
  },
}
