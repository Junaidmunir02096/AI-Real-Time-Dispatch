import { listDriversByOrganization } from '../repositories/driver.repository.js'
import type { AuthenticationContext } from '../types/auth.js'

const staleLocationMilliseconds = 2 * 60 * 1000

export async function getFleetTrackingSnapshot(context: AuthenticationContext) {
  const now = Date.now()
  const drivers = await listDriversByOrganization(context.user.organization.id)

  return {
    generatedAt: new Date(now).toISOString(),
    staleAfterSeconds: staleLocationMilliseconds / 1000,
    drivers: drivers.map((driver) => {
      const location = driver.currentLocation
      const locationStatus = !driver.isOnDuty
        ? 'offline'
        : !location || now - location.receivedAt.getTime() > staleLocationMilliseconds
          ? 'stale'
          : 'online'

      return {
        id: driver.id,
        referenceCode: driver.referenceCode,
        name: driver.name,
        initials: driver.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
        status: driver.status.toLowerCase(),
        isActive: driver.isActive,
        isOnDuty: driver.isOnDuty,
        locationStatus,
        vehicleLabel: driver.vehicleLabel,
        vehicleType: driver.vehicleType,
        capacity: driver.capacity,
        rating: Number(driver.rating),
        activeOrderCount: driver.assignments.length,
        currentOrderId: driver.assignments[0]?.order.referenceCode ?? null,
        currentLocation: location ? {
          latitude: Number(location.latitude),
          longitude: Number(location.longitude),
          accuracyMeters: location.accuracyMeters === null ? null : Number(location.accuracyMeters),
          label: location.label,
          recordedAt: location.recordedAt.toISOString(),
          receivedAt: location.receivedAt.toISOString(),
        } : null,
      }
    }),
  }
}
