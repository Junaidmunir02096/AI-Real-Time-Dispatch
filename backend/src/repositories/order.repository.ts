import { prisma, type DatabaseClient } from '../database/prisma.js'
import { AssignmentStatus, type DriverStatus, type OrderPriority, type OrderStatus } from '../generated/prisma/enums.js'
import type { Prisma } from '../generated/prisma/client.js'

const activeAssignmentStatuses = [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] as const

const orderListInclude = {
  assignments: {
    where: { status: { in: [...activeAssignmentStatuses] } },
    include: { driver: true },
  },
  deliveryEvents: { orderBy: { occurredAt: 'desc' as const }, take: 1 },
  deliveryProof: true,
  deliveryExceptions: { orderBy: { createdAt: 'desc' as const }, take: 3 },
} satisfies Prisma.OrderInclude

const orderDetailsInclude = {
  assignments: { include: { driver: true }, orderBy: { createdAt: 'desc' as const } },
  deliveryEvents: { orderBy: { occurredAt: 'desc' as const } },
  dispatchDecisions: { orderBy: { createdAt: 'desc' as const }, take: 10 },
  deliveryProof: true,
  deliveryExceptions: { orderBy: { createdAt: 'desc' as const } },
} satisfies Prisma.OrderInclude

interface OrderListParams {
  organizationId: string
  page: number
  pageSize: number
  priority?: OrderPriority
  search?: string
  sortBy: 'requestedAt' | 'updatedAt' | 'priority' | 'status'
  sortOrder: 'asc' | 'desc'
  status?: OrderStatus
}

export async function listOrders(params: OrderListParams) {
  const where: Prisma.OrderWhereInput = {
    organizationId: params.organizationId,
    ...(params.status ? { status: params.status } : {}),
    ...(params.priority ? { priority: params.priority } : {}),
    ...(params.search ? {
      OR: [
        { referenceCode: { contains: params.search, mode: 'insensitive' } },
        { customerName: { contains: params.search, mode: 'insensitive' } },
        { pickupLabel: { contains: params.search, mode: 'insensitive' } },
        { dropoffLabel: { contains: params.search, mode: 'insensitive' } },
      ],
    } : {}),
  }
  const orderBy = { [params.sortBy]: params.sortOrder } satisfies Prisma.OrderOrderByWithRelationInput
  const [items, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      include: orderListInclude,
      orderBy,
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.order.count({ where }),
  ])
  return { items, total }
}

export function listOrdersByOrganization(organizationId: string) {
  return prisma.order.findMany({ where: { organizationId }, orderBy: { requestedAt: 'desc' }, include: orderListInclude })
}

export function findOrderById(database: DatabaseClient, organizationId: string, orderId: string) {
  return database.order.findFirst({ where: { id: orderId, organizationId }, include: orderDetailsInclude })
}

export function createOrderRecord(database: DatabaseClient, data: Prisma.OrderUncheckedCreateInput) {
  return database.order.create({ data })
}

export function updateOrderRecord(database: DatabaseClient, organizationId: string, orderId: string, version: number, data: Prisma.OrderUpdateManyMutationInput) {
  return database.order.updateMany({
    where: { id: orderId, organizationId, version },
    data: { ...data, version: { increment: 1 } },
  })
}

export function createDeliveryEvent(database: DatabaseClient, data: Prisma.DeliveryEventUncheckedCreateInput) {
  return database.deliveryEvent.create({ data })
}

export function findActiveAssignment(database: DatabaseClient, orderId: string) {
  return database.assignment.findFirst({
    where: { orderId, status: { in: [...activeAssignmentStatuses] } },
  })
}

export function updateAssignmentStatus(database: DatabaseClient, assignmentId: string, status: AssignmentStatus, timestamps: Pick<Prisma.AssignmentUpdateInput, 'startedAt' | 'completedAt' | 'cancelledAt' | 'cancellationReason'> = {}) {
  return database.assignment.update({
    where: { id: assignmentId },
    data: { status, version: { increment: 1 }, ...timestamps },
  })
}

export function countOtherActiveDriverAssignments(database: DatabaseClient, driverId: string, excludedAssignmentId: string) {
  return database.assignment.count({
    where: { driverId, id: { not: excludedAssignmentId }, status: { in: [...activeAssignmentStatuses] } },
  })
}

export function updateDriverStatus(database: DatabaseClient, driverId: string, status: DriverStatus) {
  return database.driver.update({ where: { id: driverId }, data: { status, version: { increment: 1 } } })
}
