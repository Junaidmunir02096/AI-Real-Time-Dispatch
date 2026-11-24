import { io, type Socket } from 'socket.io-client'
import { environment } from '../config/environment'
import { fleetDrivers, fleetMapMarkers } from '../data/mock-fleet-data'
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

/** Lightweight patch emitted by the backend on each GPS update — avoids a full REST re-fetch */
export interface DriverLocationPatch {
  accuracyMeters: number | null
  driverId: string
  latitude: number
  longitude: number
  receivedAt: string
  recordedAt: string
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

const requiredFiniteNumber = (record: Record<string, unknown>, key: string, range?: { min: number; max: number }) => {
  const value = record[key]
  if (typeof value !== 'number' || !Number.isFinite(value) || (range && (value < range.min || value > range.max))) {
    throw new Error(`Invalid fleet response: ${key}`)
  }
  return value
}

const optionalIsoDate = (value: unknown, key: string) => {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) throw new Error(`Invalid fleet response: ${key}`)
  return value
}

export const positionMarkers = (drivers: readonly LiveFleetDriver[]): FleetMapMarker[] => {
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
    const hasLocation = isRecord(location)
    const latitude = hasLocation ? requiredFiniteNumber(location, 'latitude', { min: -90, max: 90 }) : null
    const longitude = hasLocation ? requiredFiniteNumber(location, 'longitude', { min: -180, max: 180 }) : null
    const recordedAt = hasLocation ? optionalIsoDate(location.recordedAt, 'recordedAt') : null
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
        latitude: latitude as number,
        longitude: longitude as number,
        label: typeof location.label === 'string' && location.label ? location.label : `${latitude?.toFixed(5)}, ${longitude?.toFixed(5)}`,
      } : { latitude: 0, longitude: 0, label: 'No GPS location received' },
      isOnDuty: item.isOnDuty === true,
      locationRecordedAt: recordedAt,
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

const getMockFleetSnapshot = (): LiveFleetSnapshot => {
  const drivers: LiveFleetDriver[] = fleetDrivers.map((d) => ({
    ...d,
    isOnDuty: d.status !== 'offline',
    locationRecordedAt: new Date().toISOString(),
    locationStatus: d.status === 'offline' ? ('offline' as const) : ('online' as const),
  }))
  return {
    drivers,
    generatedAt: new Date().toISOString(),
    markers: fleetMapMarkers,
    staleAfterSeconds: 60,
  }
}

/** Parse and validate a raw `driver:location.updated` socket event into a DriverLocationPatch. Returns null if the payload is malformed. */
function parseLocationPatch(event: unknown): DriverLocationPatch | null {
  if (!isRecord(event)) return null
  const driverId = typeof event.driverId === 'string' ? event.driverId : null
  const latitude = typeof event.latitude === 'number' && Number.isFinite(event.latitude) ? event.latitude : null
  const longitude = typeof event.longitude === 'number' && Number.isFinite(event.longitude) ? event.longitude : null
  const receivedAt = typeof event.receivedAt === 'string' ? event.receivedAt : new Date().toISOString()
  const recordedAt = typeof event.recordedAt === 'string' ? event.recordedAt : new Date().toISOString()
  if (!driverId || latitude === null || longitude === null) return null
  return {
    accuracyMeters: typeof event.accuracyMeters === 'number' ? event.accuracyMeters : null,
    driverId,
    latitude,
    longitude,
    receivedAt,
    recordedAt,
  }
}

export const liveTrackingService = {
  async getSnapshot(): Promise<LiveFleetSnapshot> {
    if (environment.dataSource === 'mock') {
      return getMockFleetSnapshot()
    }
    try {
      return parseSnapshot(await browserApiRequest('/tracking/fleet'))
    } catch (error) {
      if (import.meta.env.DEV) {
        return getMockFleetSnapshot()
      }
      throw error
    }
  },
  subscribe(
    onChange: () => void,
    onStatus: (status: LocationConnectionStatus) => void,
    onLocationPatch?: (patch: DriverLocationPatch) => void,
  ) {
    if (environment.dataSource === 'mock') {
      onStatus('connected')
      return () => {}
    }
    const socket: Socket<ServerEvents> = io(environment.socketUrl, {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 500,
      reconnectionDelayMax: 10_000,
      timeout: 10_000,
    })
    onStatus('connecting')
    let hasConnected = false
    socket.on('connect', () => {
      onStatus('connected')
      if (hasConnected) onChange()
      hasConnected = true
    })
    socket.on('disconnect', () => onStatus('disconnected'))
    socket.on('connect_error', () => onStatus('disconnected'))
    socket.on('driver:location.updated', (event: unknown) => {
      if (onLocationPatch) {
        const patch = parseLocationPatch(event)
        if (patch) {
          onLocationPatch(patch)
          return
        }
      }
      // Fallback to full refresh if no patch handler or malformed payload
      onChange()
    })
    socket.on('driver:duty.updated', onChange)
    socket.on('order:status.updated', onChange)
    return () => socket.disconnect()
  },
}
