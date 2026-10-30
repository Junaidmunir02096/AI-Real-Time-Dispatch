import type { Prisma } from '../generated/prisma/client.js'
import { AssignmentStatus } from '../generated/prisma/enums.js'
import type { DatabaseClient } from '../database/prisma.js'

const activeAssignmentStatuses = [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] as const

const portalDriverInclude = {
  currentLocation: true,
  assignments: {
    where: { status: { in: [...activeAssignmentStatuses] } },
    include: { order: { include: { deliveryProof: true, deliveryExceptions: { orderBy: { createdAt: 'desc' } } } } },
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.DriverInclude

export function findPortalDriver(database: DatabaseClient, organizationId: string, driverId: string) {
  return database.driver.findFirst({
    where: { id: driverId, organizationId },
    include: portalDriverInclude,
  })
}

export function countActivePortalAssignments(database: DatabaseClient, driverId: string) {
  return database.assignment.count({
    where: { driverId, status: { in: [...activeAssignmentStatuses] } },
  })
}

export function updateDriverDuty(
  database: DatabaseClient,
  organizationId: string,
  driverId: string,
  data: Prisma.DriverUpdateManyMutationInput,
) {
  return database.driver.updateMany({
    where: { id: driverId, organizationId },
    data: { ...data, version: { increment: 1 } },
  })
}

export function createLocationHistory(database: DatabaseClient, data: Prisma.LocationHistoryUncheckedCreateInput) {
  return database.locationHistory.create({ data })
}

export function upsertCurrentLocation(database: DatabaseClient, data: {
  accuracyMeters: number | null
  driverId: string
  latitude: number
  longitude: number
  organizationId: string
  recordedAt: Date
  receivedAt: Date
}) {
  return database.driverLocation.upsert({
    where: { driverId: data.driverId },
    create: data,
    update: {
      accuracyMeters: data.accuracyMeters,
      latitude: data.latitude,
      longitude: data.longitude,
      recordedAt: data.recordedAt,
      receivedAt: data.receivedAt,
      organizationId: data.organizationId,
    },
  })
}

export function listPortalAssignments(database: DatabaseClient, organizationId: string, driverId: string) {
  return database.assignment.findMany({
    where: { organizationId, driverId },
    include: { order: { include: { deliveryProof: true, deliveryExceptions: { orderBy: { createdAt: 'desc' } } } } },
    orderBy: { createdAt: 'desc' },
  })
}

export function findPortalAssignmentByOrder(database: DatabaseClient, organizationId: string, driverId: string, orderId: string) {
  return database.assignment.findFirst({
    where: { organizationId, driverId, orderId },
    include: { order: { include: { deliveryEvents: { orderBy: { occurredAt: 'desc' } }, deliveryProof: true, deliveryExceptions: { orderBy: { createdAt: 'desc' } } } } },
    orderBy: { createdAt: 'desc' },
  })
}
