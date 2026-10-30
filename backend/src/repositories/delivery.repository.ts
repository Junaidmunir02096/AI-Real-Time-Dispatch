import type { DatabaseClient } from '../database/prisma.js'
import type { Prisma } from '../generated/prisma/client.js'
import { AssignmentStatus, OrderStatus } from '../generated/prisma/enums.js'

const deliveryInclude = {
  deliveryProof: true,
  deliveryExceptions: { orderBy: { createdAt: 'desc' as const } },
} satisfies Prisma.OrderInclude

export function findDeliveryOrder(database: DatabaseClient, organizationId: string, orderId: string) {
  return database.order.findFirst({
    where: { id: orderId, organizationId },
    include: {
      ...deliveryInclude,
      assignments: { include: { driver: true }, orderBy: { createdAt: 'desc' } },
    },
  })
}

export function findDriverDeliveryAssignment(database: DatabaseClient, organizationId: string, driverId: string, orderId: string) {
  return database.assignment.findFirst({
    where: {
      organizationId,
      driverId,
      orderId,
      status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] },
    },
    include: { order: true },
    orderBy: { createdAt: 'desc' },
  })
}

export function createDeliveryProof(database: DatabaseClient, data: Prisma.DeliveryProofUncheckedCreateInput) {
  return database.deliveryProof.create({ data })
}

export function createDeliveryException(database: DatabaseClient, data: Prisma.DeliveryExceptionUncheckedCreateInput) {
  return database.deliveryException.create({ data })
}

export function updateDeliveryOrder(database: DatabaseClient, organizationId: string, orderId: string, version: number, status: OrderStatus) {
  return database.order.updateMany({
    where: { id: orderId, organizationId, version },
    data: {
      status,
      version: { increment: 1 },
      ...(status === OrderStatus.DELIVERED ? { deliveredAt: new Date() } : { deliveredAt: null }),
    },
  })
}

export function findLatestOpenException(database: DatabaseClient, organizationId: string, orderId: string) {
  return database.deliveryException.findFirst({
    where: { organizationId, orderId, resolvedAt: null },
    orderBy: { createdAt: 'desc' },
  })
}
