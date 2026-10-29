import { prisma } from '../database/prisma.js'
import { AssignmentStatus, DeliveryEventType, DriverStatus, OrderStatus } from '../generated/prisma/enums.js'

/**
 * Eligibility check for drivers
 */
const isDriverEligible = (driver: any): boolean => {
  return driver.isActive && driver.status === DriverStatus.AVAILABLE
}

/**
 * Capacity check: driver has fewer active assignments than capacity
 */
const hasDriverCapacity = async (driverId: string, organizationId: string): Promise<boolean> => {
  const activeCount = await prisma.assignment.count({
    where: {
      driverId,
      organizationId,
      status: AssignmentStatus.ACTIVE,
    },
  })
  const driver = await prisma.driver.findFirst({
    where: { id: driverId, organizationId },
    select: { capacity: true },
  })
  if (!driver) return false
  return activeCount < (driver.capacity ?? 1)
}

/**
 * Calculate Haversine distance in kilometers between two points */
const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371 // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2
  const c = 2 * Math.asin(Math.sqrt(a))
  return R * c
}

/**
 * Get the nearest unassigned orders for an organization */
export async function getNearestUnassignedOrders(organizationId: string, driverId?: string) {
  const where: any = {
    organizationId,
    status: OrderStatus.UNASSIGNED,
  }
  if (driverId) {
    where.id = { not: driverId } // exclude already assigned
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      assignments: {
        where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } },
        take: 1,
      },
    },
    orderBy: { requestedAt: 'asc' },
    take: 20,
  })

  return orders
}

/**
 * Get eligible drivers for dispatch recommendations
 */
export async function getEligibleDrivers(organizationId: string, excludeDriverId?: string) {
  const drivers = await prisma.driver.findMany({
    where: {
      organizationId,
      isActive: true,
      status: DriverStatus.AVAILABLE,
      ...(excludeDriverId ? { id: { not: excludeDriverId } } : {}),
    },
    include: {
      currentLocation: true,
      assignments: {
        where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } },
      },
    },
  })

  return drivers.filter(isDriverEligible)
}

/**
 * Generate dispatch recommendations for unassigned orders.
 * Returns top N recommendations sorted by suitability score.
 */
export async function generateRecommendations(organizationId: string, limit: number = 5) {
  const unassignedOrders = await getNearestUnassignedOrders(organizationId)
  const eligibleDrivers = await getEligibleDrivers(organizationId)

  const recommendations: Array<{
    orderId: string
    orderReferenceCode: string
    driverId: string
    driverReferenceCode: string
    driverName: string
    distanceKm: number
    pickupEtaMinutes: number
    score: number
    factors: string[]
  }> = []

  for (const order of unassignedOrders) {
    const pickupLat = order.pickupLatitude ?? null
    const pickupLng = order.pickupLongitude ?? null

    for (const driver of eligibleDrivers) {
      // Skip if driver has no location data (stale)
      if (!driver.currentLocation?.latitude || !driver.currentLocation?.longitude) {
        continue
      }

      // Capacity check
      const hasCap = await hasDriverCapacity(driver.id, organizationId)
      if (!hasCap) continue

      // Calculate distance
      const distance = haversineKm(
        driver.currentLocation.latitude,
        driver.currentLocation.longitude,
        pickupLat!,
        pickupLng!
      )

      // Estimate pickup ETA (simple: ~30 min per 20km, minimum 10, maximum 60)
      const rawEta = Math.max(10, Math.min(60, Math.round(distance / 20 * 60)))
      const pickupEtaMinutes = rawEta

      // Suitability score (0-100):
      // - Distance weight: closer is better (inverse, capped at 30 points)
      // - Workload weight: fewer active assignments is better (up to 25 points)
      // - Status bonus: available drivers get small boost
      const distanceScore = Math.max(0, Math.round(30 - distance * 1.5)) // 30 points max, ~1.5 km per point
      const workloadScore = Math.max(0, Math.round(25 - driver.assignments.length * 5)) // 25 points max
      const statusScore = 5 // available driver bonus
      const totalScore = Math.min(100, distanceScore + workloadScore + statusScore)

      recommendations.push({
        orderId: order.id,
        orderReferenceCode: order.referenceCode,
        driverId: driver.id,
        driverReferenceCode: driver.referenceCode,
        driverName: driver.name,
        distanceKm: Math.round(distance * 100) / 100,
        pickupEtaMinutes,
        score: totalScore,
        factors: [
          `${distanceScore}pts distance`,
          `${workloadScore}pts workload`,
          `${statusScore}pts status`,
        ],
      })
    }
  }

  // Sort by score descending, then by distance ascending
  recommendations.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.distanceKm - b.distanceKm
  })

  // Deduplicate: each driver appears at most once (keep their best recommendation)
  const seenDrivers = new Set<string>()
  const deduped = recommendations.filter((rec) => {
    if (seenDrivers.has(rec.driverId)) return false
    seenDrivers.add(rec.driverId)
    return true
  })

  // Return top N
  return deduped.slice(0, limit)
}

/**
 * Approve and assign a driver to an order.
 * Returns the dispatch decision and updates order/driver state.
 */
export async function approveAndAssign(
  organizationId: string,
  orderId: string,
  driverId: string,
  actorUserId: string,
  note?: string
) {
  return prisma.$transaction(async (tx) => {
    // Find the order
    const order = await tx.order.findFirst({
      where: { id: orderId, organizationId },
      include: { assignments: true },
    })
    if (!order) throw new Error('Order not found')

    // Check order is unassignable
    if (order.status !== OrderStatus.UNASSIGNED) {
      throw new Error('Order cannot be assigned: not in unassigned state')
    }

    // Find the driver
    const driver = await tx.driver.findFirst({
      where: { id: driverId, organizationId },
    })
    if (!driver) throw new Error('Driver not found')

    // Double-check capacity within transaction
    const activeCount = await tx.assignment.count({
      where: { driverId, organizationId, status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } },
    })
    if (activeCount >= (driver.capacity ?? 1)) {
      throw new Error('Driver at full capacity')
    }

    // Create dispatch decision
    const decision = await tx.dispatchDecision.create({
      data: {
        organizationId,
        orderId,
        driverId,
        type: 'approval',
        score: 100, // perfect match for approved assignment
        policyVersion: 'dispatch-v1',
        reason: note || 'Driver approved for assignment',
        factors: JSON.stringify({
          assignedBy: actorUserId,
          distanceKm: 0,
          etaMinutes: 0,
        }),
      },
    })

    // Create assignment
    const assignment = await tx.assignment.create({
      data: {
        organizationId,
        orderId,
        driverId,
        status: AssignmentStatus.APPROVED,
        dispatchDecisionId: decision.id,
        approvedByUserId: actorUserId,
      },
    })

    // Update order status to assigned
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.ASSIGNED,
        version: { increment: 1 },
      },
    })

    // Update driver status to on_trip (or keep AVAILABLE if they have other assignments)
    const driverAssignmentCount = await tx.assignment.count({
      where: { driverId, status: AssignmentStatus.ACTIVE },
    })
    if (driverAssignmentCount >= (driver.capacity ?? 1)) {
      // Driver is now at capacity, keep them available if they have slots
      // Actually, if they just took this assignment and are at capacity, they should stay available
      // but marked as having an active assignment
    }

    // Create delivery event
    await tx.deliveryEvent.create({
      data: {
        organizationId,
        orderId,
        assignmentId: assignment.id,
        type: DeliveryEventType.DRIVER_ASSIGNED,
        fromStatus: OrderStatus.UNASSIGNED,
        toStatus: OrderStatus.ASSIGNED,
        note,
        occurredAt: new Date(),
      },
    })

    return {
      decision,
      assignment,
      order,
      driver,
    }
  })
}

/**
 * Safe reassign: only for orders that are approved but not yet started/completed
 */
export async function safeReassign(
  organizationId: string,
  orderId: string,
  newDriverId: string,
  actorUserId: string,
  note?: string
) {
  return prisma.$transaction(async (tx) => {
    // Find the order with its assignment
    const order = await tx.order.findFirst({
      where: { id: orderId, organizationId },
      include: {
        assignments: {
          where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } },
          take: 1,
        },
      },
    })
    if (!order) throw new Error('Order not found')

    // Check order can be reassigned (approved but not started)
    const assignment = order.assignments[0]
    if (!assignment) {
      throw new Error('Order has no active assignment - cannot reassign')
    }

    if (assignment.status === AssignmentStatus.COMPLETED) {
      throw new Error('Cannot reassign completed order')
    }

    if (assignment.status === AssignmentStatus.CANCELLED) {
      throw new Error('Cannot reassign cancelled order')
    }

    // Check order is not in transit (no handover workflow implemented yet)
    if (order.status === OrderStatus.IN_TRANSIT) {
      throw new Error('Order already in transit - cannot reassign without handover workflow')
    }

    // Find the new driver
    const newDriver = await tx.driver.findFirst({
      where: { id: newDriverId, organizationId, isActive: true },
    })
    if (!newDriver) throw new Error('New driver not found')

    // Check new driver has capacity
    const activeCount = await tx.assignment.count({
      where: { driverId: newDriverId, organizationId, status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } },
    })
    if (activeCount >= (newDriver.capacity ?? 1)) {
      throw new Error('New driver at full capacity')
    }

    // Find the current assignment
    const currentAssignment = await tx.assignment.findFirst({
      where: { id: assignment.id, organizationId },
    })

    // Create dispatch decision for reassignment
    const decision = await tx.dispatchDecision.create({
      data: {
        organizationId,
        orderId,
        driverId: newDriverId,
        type: 'reassignment',
        policyVersion: 'dispatch-v1',
        reason: note || 'Order reassigned to different driver',
        factors: JSON.stringify({
          assignedBy: actorUserId,
          previousDriverId: assignment.driverId,
          rationale: 'Eligibility and capacity check passed',
        }),
      },
    })

    // Update assignment
    await tx.assignment.update({
      where: { id: currentAssignment.id },
      data: {
        driverId: newDriverId,
        status: AssignmentStatus.APPROVED,
        dispatchDecisionId: decision.id,
      },
    })

    // Update dispatch decision to link to assignment
    await tx.dispatchDecision.update({
      where: { id: decision.id },
      data: { assignment: { connect: { id: currentAssignment.id } } },
    })

    // Create delivery event
    await tx.deliveryEvent.create({
      data: {
        organizationId,
        orderId,
        assignmentId: currentAssignment.id,
        type: DeliveryEventType.STATUS_CHANGED,
        fromStatus: order.status,
        toStatus: order.status,
        note: `Reassigned from driver ${assignment.driverId} to ${newDriverId}`,
        occurredAt: new Date(),
      },
    })

    return {
      decision,
      assignment: currentAssignment,
      order,
      newDriver: newDriver,
    }
  })
}