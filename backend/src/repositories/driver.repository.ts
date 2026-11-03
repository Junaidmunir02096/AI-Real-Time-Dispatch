import { prisma, type DatabaseClient } from '../database/prisma.js'
import { AssignmentStatus, type DriverStatus, type OrderStatus } from '../generated/prisma/enums.js'
import type { Prisma } from '../generated/prisma/client.js'

const activeAssignmentStatuses = [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] as const

const driverInclude = {
  user: { select: { email: true, passwordHash: true } },
  currentLocation: true,
  assignments: {
    where: { status: { in: [...activeAssignmentStatuses] } },
    select: {
      id: true,
      status: true,
      order: { select: { id: true, referenceCode: true, status: true } },
    },
  },
} satisfies Prisma.DriverInclude

interface DriverListParams {
  active?: boolean
  organizationId: string
  page: number
  pageSize: number
  search?: string
  sortBy: 'name' | 'status' | 'createdAt'
  sortOrder: 'asc' | 'desc'
  status?: DriverStatus
}

export async function listDrivers(params: DriverListParams) {
  const where: Prisma.DriverWhereInput = {
    organizationId: params.organizationId,
    ...(params.status ? { status: params.status } : {}),
    ...(params.active === undefined ? {} : { isActive: params.active }),
    ...(params.search ? {
      OR: [
        { name: { contains: params.search, mode: 'insensitive' } },
        { referenceCode: { contains: params.search, mode: 'insensitive' } },
        { vehicleLabel: { contains: params.search, mode: 'insensitive' } },
        { vehicleType: { contains: params.search, mode: 'insensitive' } },
      ],
    } : {}),
  }
  const orderBy = { [params.sortBy]: params.sortOrder } satisfies Prisma.DriverOrderByWithRelationInput

  const todayUtc = new Date()
  todayUtc.setUTCHours(0, 0, 0, 0)
  const [items, total, completedToday] = await prisma.$transaction([
    prisma.driver.findMany({
      where,
      include: driverInclude,
      orderBy,
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.driver.count({ where }),
    prisma.assignment.groupBy({
      by: ['driverId'],
      where: {
        organizationId: params.organizationId,
        status: AssignmentStatus.COMPLETED,
        completedAt: { gte: todayUtc },
      },
      _count: { _all: true },
    }),
  ])

  const deliveriesToday = new Map(completedToday.map((item) => [item.driverId, item._count._all]))
  return { items, total, deliveriesToday }
}

export function listDriversByOrganization(organizationId: string) {
  return prisma.driver.findMany({ where: { organizationId }, orderBy: { name: 'asc' }, include: driverInclude })
}

export function findDriverById(database: DatabaseClient, organizationId: string, driverId: string) {
  return database.driver.findFirst({ where: { id: driverId, organizationId }, include: driverInclude })
}

export function createDriverRecord(database: DatabaseClient, data: Prisma.DriverUncheckedCreateInput) {
  return database.driver.create({ data, include: driverInclude })
}

export function updateDriverRecord(database: DatabaseClient, organizationId: string, driverId: string, version: number, data: Prisma.DriverUpdateManyMutationInput) {
  return database.driver.updateMany({
    where: { id: driverId, organizationId, version },
    data: { ...data, version: { increment: 1 } },
  })
}

export function countActiveDriverAssignments(database: DatabaseClient, driverId: string) {
  return database.assignment.count({
    where: { driverId, status: { in: [...activeAssignmentStatuses] } },
  })
}

export function countDriverDeliveriesSince(database: DatabaseClient, driverId: string, since: Date) {
  return database.assignment.count({
    where: { driverId, status: AssignmentStatus.COMPLETED, completedAt: { gte: since } },
  })
}

interface DriverOrdersParams {
  driverId: string
  organizationId: string
  page: number
  pageSize: number
  sortOrder: 'asc' | 'desc'
  status?: OrderStatus
}

export async function listDriverOrders(params: DriverOrdersParams) {
  const where: Prisma.AssignmentWhereInput = {
    organizationId: params.organizationId,
    driverId: params.driverId,
    ...(params.status ? { order: { status: params.status } } : {}),
  }
  const [items, total] = await prisma.$transaction([
    prisma.assignment.findMany({
      where,
      include: { order: true },
      orderBy: { createdAt: params.sortOrder },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.assignment.count({ where }),
  ])
  return { items, total }
}
