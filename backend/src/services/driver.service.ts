import { createHash, randomBytes } from 'node:crypto'
import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { DriverStatus, OrderStatus, UserRole } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { countActiveDriverAssignments, countDriverDeliveriesSince, createDriverRecord, findDriverById, listDriverOrders, listDrivers, updateDriverRecord } from '../repositories/driver.repository.js'
import { createReferenceCode } from '../utils/reference-code.js'
import { hasPrismaErrorCode } from '../utils/prisma-error.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { CreateDriverInput, DriverListQuery, DriverOrdersQuery, UpdateDriverInput } from '../validators/driver.validators.js'

const apiToDriverStatus = {
  available: DriverStatus.AVAILABLE,
  on_trip: DriverStatus.ON_TRIP,
  offline: DriverStatus.OFFLINE,
} as const

const driverStatusToApi = {
  [DriverStatus.AVAILABLE]: 'available',
  [DriverStatus.ON_TRIP]: 'on_trip',
  [DriverStatus.OFFLINE]: 'offline',
} as const

const apiToOrderStatus = {
  unassigned: OrderStatus.UNASSIGNED,
  assigned: OrderStatus.ASSIGNED,
  in_transit: OrderStatus.IN_TRANSIT,
  delivered: OrderStatus.DELIVERED,
  cancelled: OrderStatus.CANCELLED,
} as const

type DriverRecord = NonNullable<Awaited<ReturnType<typeof findDriverById>>>

const driverNotFound = () => new AppError({ code: 'DRIVER_NOT_FOUND', message: 'Driver was not found.', statusCode: 404 })
const versionConflict = () => new AppError({ code: 'DRIVER_VERSION_CONFLICT', message: 'Driver data changed. Refresh and try again.', statusCode: 409 })
const invitationLifetimeMilliseconds = 24 * 60 * 60 * 1000
const hashInvitationToken = (token: string) => createHash('sha256').update(token).digest('hex')

const toDriverDto = (driver: DriverRecord, deliveriesToday: number) => {
  const activeOrders = driver.assignments.map((assignment) => ({
    assignmentId: assignment.id,
    orderId: assignment.order.id,
    referenceCode: assignment.order.referenceCode,
    status: assignment.order.status.toLowerCase(),
  }))

  return {
    id: driver.id,
    accountEmail: driver.user?.email ?? null,
    accountStatus: driver.user?.passwordHash ? 'active' : 'invited',
    referenceCode: driver.referenceCode,
    name: driver.name,
    initials: driver.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
    status: driverStatusToApi[driver.status],
    isActive: driver.isActive,
    isOnDuty: driver.isOnDuty,
    vehicleLabel: driver.vehicleLabel,
    vehicleType: driver.vehicleType,
    capacity: driver.capacity,
    rating: Number(driver.rating),
    activeOrderCount: activeOrders.length,
    deliveriesToday,
    activeOrders,
    currentOrderId: activeOrders[0]?.referenceCode ?? null,
    currentLocation: driver.currentLocation ? {
      latitude: Number(driver.currentLocation.latitude),
      longitude: Number(driver.currentLocation.longitude),
      label: driver.currentLocation.label,
      accuracyMeters: driver.currentLocation.accuracyMeters === null ? null : Number(driver.currentLocation.accuracyMeters),
      recordedAt: driver.currentLocation.recordedAt.toISOString(),
    } : null,
    version: driver.version,
    createdAt: driver.createdAt.toISOString(),
    updatedAt: driver.updatedAt.toISOString(),
  }
}

export async function getDrivers(context: AuthenticationContext, query: DriverListQuery) {
  const result = await listDrivers({
    organizationId: context.user.organization.id,
    page: query.page,
    pageSize: query.pageSize,
    ...(query.search === undefined ? {} : { search: query.search }),
    ...(query.status === undefined ? {} : { status: apiToDriverStatus[query.status] }),
    ...(query.active === undefined ? {} : { active: query.active }),
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
  })

  return {
    items: result.items.map((driver) => toDriverDto(driver, result.deliveriesToday.get(driver.id) ?? 0)),
    total: result.total,
  }
}

export async function getDriver(context: AuthenticationContext, driverId: string) {
  const driver = await findDriverById(prisma, context.user.organization.id, driverId)
  if (!driver) throw driverNotFound()
  const todayUtc = new Date()
  todayUtc.setUTCHours(0, 0, 0, 0)
  const deliveriesToday = await countDriverDeliveriesSince(prisma, driver.id, todayUtc)
  return toDriverDto(driver, deliveriesToday)
}

export async function createDriver(context: AuthenticationContext, input: CreateDriverInput, requestId: string) {
  const rawInvitationToken = randomBytes(32).toString('base64url')
  try {
    const result = await prisma.$transaction(async (transaction) => {
      const invitationExpiresAt = new Date(Date.now() + invitationLifetimeMilliseconds)
      const user = await transaction.user.create({
        data: {
          organizationId: context.user.organization.id,
          email: input.email,
          displayName: input.name,
          role: UserRole.DRIVER,
          invitationTokenHash: hashInvitationToken(rawInvitationToken),
          invitationExpiresAt,
        },
      })
      const driver = await createDriverRecord(transaction, {
        organizationId: context.user.organization.id,
        userId: user.id,
        referenceCode: createReferenceCode('DRV'),
        name: input.name,
        status: apiToDriverStatus[input.status],
        vehicleLabel: input.vehicleLabel,
        vehicleType: input.vehicleType,
        capacity: input.capacity,
      })
      await createAuditLog(transaction, {
        organizationId: context.user.organization.id,
        actorUserId: context.user.id,
        action: 'driver.created',
        entityType: 'driver',
        entityId: driver.id,
        requestId,
        details: { referenceCode: driver.referenceCode },
      })
      return { driver: toDriverDto(driver, 0), invitationExpiresAt: invitationExpiresAt.toISOString() }
    })
    return { ...result.driver, invitationToken: rawInvitationToken, invitationExpiresAt: result.invitationExpiresAt, accountStatus: 'invited' as const, accountEmail: input.email }
  } catch (error) {
    if (hasPrismaErrorCode(error, 'P2002')) {
      throw new AppError({ code: 'DRIVER_CONFLICT', message: 'A driver with that email or vehicle identifier already exists.', statusCode: 409 })
    }
    throw error
  }
}

export async function updateDriver(context: AuthenticationContext, driverId: string, input: UpdateDriverInput, requestId: string) {
  try {
    return await prisma.$transaction(async (transaction) => {
      const current = await findDriverById(transaction, context.user.organization.id, driverId)
      if (!current) throw driverNotFound()
      if (current.version !== input.version) throw versionConflict()

      const activeAssignments = await countActiveDriverAssignments(transaction, current.id)
      if (input.capacity !== undefined && input.capacity < activeAssignments) {
        throw new AppError({ code: 'DRIVER_CAPACITY_CONFLICT', message: 'Capacity cannot be lower than the driver’s active assignments.', statusCode: 409 })
      }

      const updated = await updateDriverRecord(transaction, context.user.organization.id, driverId, input.version, {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.vehicleLabel === undefined ? {} : { vehicleLabel: input.vehicleLabel }),
        ...(input.vehicleType === undefined ? {} : { vehicleType: input.vehicleType }),
        ...(input.capacity === undefined ? {} : { capacity: input.capacity }),
      })
      if (updated.count !== 1) throw versionConflict()

      await createAuditLog(transaction, {
        organizationId: context.user.organization.id,
        actorUserId: context.user.id,
        action: 'driver.updated',
        entityType: 'driver',
        entityId: driverId,
        requestId,
        details: { fields: Object.keys(input).filter((key) => key !== 'version') },
      })

      const driver = await findDriverById(transaction, context.user.organization.id, driverId)
      if (!driver) throw driverNotFound()
      const todayUtc = new Date()
      todayUtc.setUTCHours(0, 0, 0, 0)
      const deliveriesToday = await countDriverDeliveriesSince(transaction, driver.id, todayUtc)
      return toDriverDto(driver, deliveriesToday)
    })
  } catch (error) {
    if (hasPrismaErrorCode(error, 'P2002')) {
      throw new AppError({ code: 'DRIVER_CONFLICT', message: 'A driver with that vehicle identifier already exists.', statusCode: 409 })
    }
    throw error
  }
}

export async function setDriverActive(context: AuthenticationContext, driverId: string, version: number, isActive: boolean, requestId: string) {
  return prisma.$transaction(async (transaction) => {
    const current = await findDriverById(transaction, context.user.organization.id, driverId)
    if (!current) throw driverNotFound()
    if (current.version !== version) throw versionConflict()

    const activeAssignments = await countActiveDriverAssignments(transaction, current.id)
    if (!isActive && activeAssignments > 0) {
      throw new AppError({ code: 'DRIVER_HAS_ACTIVE_ASSIGNMENTS', message: 'A driver with active assignments cannot be deactivated.', statusCode: 409 })
    }

    const updated = await updateDriverRecord(transaction, context.user.organization.id, driverId, version, {
      isActive,
      status: isActive ? DriverStatus.AVAILABLE : DriverStatus.OFFLINE,
    })
    if (updated.count !== 1) throw versionConflict()

    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: isActive ? 'driver.activated' : 'driver.deactivated',
      entityType: 'driver',
      entityId: driverId,
      requestId,
    })

    const driver = await findDriverById(transaction, context.user.organization.id, driverId)
    if (!driver) throw driverNotFound()
    const todayUtc = new Date()
    todayUtc.setUTCHours(0, 0, 0, 0)
    const deliveriesToday = await countDriverDeliveriesSince(transaction, driver.id, todayUtc)
    return toDriverDto(driver, deliveriesToday)
  })
}

export async function getDriverOrders(context: AuthenticationContext, driverId: string, query: DriverOrdersQuery) {
  const driver = await findDriverById(prisma, context.user.organization.id, driverId)
  if (!driver) throw driverNotFound()
  const result = await listDriverOrders({
    organizationId: context.user.organization.id,
    driverId,
    page: query.page,
    pageSize: query.pageSize,
    sortOrder: query.sortOrder,
    ...(query.status === undefined ? {} : { status: apiToOrderStatus[query.status] }),
  })
  return {
    items: result.items.map((assignment) => ({
      assignmentId: assignment.id,
      assignmentStatus: assignment.status.toLowerCase(),
      id: assignment.order.id,
      referenceCode: assignment.order.referenceCode,
      customerName: assignment.order.customerName,
      priority: assignment.order.priority.toLowerCase(),
      status: assignment.order.status.toLowerCase(),
      pickupLabel: assignment.order.pickupLabel,
      dropoffLabel: assignment.order.dropoffLabel,
      requestedAt: assignment.order.requestedAt.toISOString(),
    })),
    total: result.total,
  }
}
