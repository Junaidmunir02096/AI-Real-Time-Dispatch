import type { DatabaseClient } from '../database/prisma.js'
import { AssignmentStatus, OrderStatus, RoutePlanStatus } from '../generated/prisma/enums.js'
import type { Prisma } from '../generated/prisma/client.js'

const activeAssignmentStatuses = [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] as const

const routePlanInclude = {
  driver: { select: { id: true, referenceCode: true, name: true, capacity: true } },
  stops: { orderBy: { sequence: 'asc' as const } },
} satisfies Prisma.RoutePlanInclude

export function findDriverRouteSnapshot(database: DatabaseClient, organizationId: string, driverId: string) {
  return database.driver.findFirst({
    where: { id: driverId, organizationId, isActive: true },
    include: {
      currentLocation: true,
      assignments: {
        where: { status: { in: [...activeAssignmentStatuses] }, order: { status: { in: [OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT] } } },
        include: { order: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  })
}

export function createRoutePlan(database: DatabaseClient, data: Prisma.RoutePlanUncheckedCreateInput) {
  return database.routePlan.create({ data, include: routePlanInclude })
}

export function findRoutePlan(database: DatabaseClient, organizationId: string, routePlanId: string) {
  return database.routePlan.findFirst({ where: { id: routePlanId, organizationId }, include: routePlanInclude })
}

export function approveRoutePlan(database: DatabaseClient, organizationId: string, routePlanId: string, version: number, approvedByUserId: string) {
  return database.routePlan.updateMany({
    where: { id: routePlanId, organizationId, version, status: RoutePlanStatus.PROPOSED },
    data: { status: RoutePlanStatus.APPROVED, approvedByUserId, approvedAt: new Date(), version: { increment: 1 } },
  })
}
