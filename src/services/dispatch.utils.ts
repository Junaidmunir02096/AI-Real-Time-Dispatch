import { prisma } from '../database/prisma.js'
import { AssignmentStatus, DriverStatus, OrderStatus } from '../generated/prisma/enums.js'

/**
 * Generate a dispatch decision record
 * This is the "algorithm" - deterministic, not ML
 */
export async function generateDispatchDecision({
  organizationId,
  orderId,
  driverId,
  _actorUserId,
  _type = 'recommendation',
  _note,
}: {
  organizationId: string
  orderId: string
  driverId: string
  _actorUserId?: string
  _type?: 'recommendation' | 'approval' | 'rejection' | 'override'
  _note?: string
}) {
  // Compute a simple suitability score
  const driver = await prisma.driver.findFirst({
    where: { id: driverId, organizationId },
    include: { currentLocation: true, assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } } } },
  })

  const order = await prisma.order.findFirst({
    where: { id: orderId, organizationId },
    include: { assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } } } },
  })

  if (!driver || !order) return null

  // Distance calculation (Haversine)
  const pickupLat = order.pickupLatitude
  const pickupLng = order.pickupLongitude
  if (!pickupLat || !pickupLng || !driver.currentLocation?.latitude || !driver.currentLocation?.longitude) {
    // Fallback: cannot compute distance
    return {
      score: 50, // neutral score when data missing
      pickupEtaMinutes: 30,
      factors: ['data_missing'],
    }
  }

  const distance = Math.round(
    ((Math.asin(Math.sqrt(
      Math.pow(Math.sin((pickupLat - driver.currentLocation.latitude) * Math.PI / 180) / 2, 2) +
        Math.cos(pickupLat * Math.PI / 180) * Math.cos(driver.currentLocation.latitude * Math.PI / 180) *
        Math.pow(Math.sin((pickupLng - driver.currentLocation.longitude) * Math.PI / 180) / 2, 2)
    )) * 2 * 6371) * 100) / 100
  )

  // ETA estimate: ~30 min per 20km, min 10, max 60
  const rawEta = Math.max(10, Math.min(60, Math.round(distance / 20 * 60)))

  // Suitability score (0-100)
  let score = 50 // base

  // Distance component: closer is better
  if (distance <= 5) score += 30
  else if (distance <= 10) score += 20
  else if (distance <= 20) score += 10
  else score -= Math.round((distance - 20) * 1.5) // penalize

  // Workload component: fewer active assignments is better
  const activeCount = driver.assignments.length
  if (activeCount === 0) score += 25
  else if (activeCount === 1) score += 15
  else if (activeCount <= 3) score += 5
  else score -= 10 // overloaded penalty

  // Status bonus
  if (driver.status === DriverStatus.AVAILABLE) score += 5

  // Capacity check
  if (activeCount >= (driver.capacity ?? 1)) score -= 20

  // Clamp to 0-100
  score = Math.max(0, Math.min(100, Math.round(score)))

  const factors: string[] = []
  if (distance <= 5) factors.push('near_pickup')
  else if (distance <= 15) factors.push('close_pickup')
  else factors.push('far_pickup')

  if (activeCount === 0) factors.push('light_load')
  else if (activeCount <= 2) factors.push('moderate_load')
  else factors.push('heavy_load')

  if (driver.status === DriverStatus.AVAILABLE) factors.push('available_status')
  if (activeCount < (driver.capacity ?? 1)) factors.push('capacity_available')

  return {
    score,
    pickupEtaMinutes: rawEta,
    factors,
    distanceKm: distance,
  }
}

/**
 * Get unassigned orders for an organization */
export async function getUnassignedOrders(organizationId: string) {
  return prisma.order.findMany({
    where: { organizationId, status: OrderStatus.UNASSIGNED },
    orderBy: { requestedAt: 'asc' },
  })
}

/**
 * Get eligible drivers for an organization */
export async function getAvailableDrivers(organizationId: string) {
  return prisma.driver.findMany({
    where: {
      organizationId,
      isActive: true,
      status: DriverStatus.AVAILABLE,
    },
    include: {
      currentLocation: true,
      assignments: {
        where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } },
      },
    },
  })
}