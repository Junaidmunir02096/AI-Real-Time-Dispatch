import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { AssignmentStatus, DriverStatus, NotificationType, OrderStatus, UserRole } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import {
  countActivePortalAssignments,
  createLocationHistory,
  findPortalAssignmentByOrder,
  findPortalDriver,
  listPortalAssignments,
  updateDriverDuty,
  upsertCurrentLocation,
} from '../repositories/driver-portal.repository.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { DriverLocationInput } from '../validators/driver-portal.validators.js'
import { notifyOrganizationRoles } from './notification.service.js'

const maximumFutureClockSkewMilliseconds = 5 * 60 * 1000

const driverProfileRequired = () => new AppError({
  code: 'DRIVER_PROFILE_REQUIRED',
  message: 'The signed-in account is not linked to a driver profile.',
  statusCode: 403,
})

const driverNotFound = () => new AppError({ code: 'DRIVER_NOT_FOUND', message: 'Driver was not found.', statusCode: 404 })

const requireDriverId = (context: AuthenticationContext) => {
  if (!context.user.driverId) throw driverProfileRequired()
  return context.user.driverId
}

type PortalDriver = NonNullable<Awaited<ReturnType<typeof findPortalDriver>>>

const toLocationDto = (location: PortalDriver['currentLocation']) => location ? {
  latitude: Number(location.latitude),
  longitude: Number(location.longitude),
  accuracyMeters: location.accuracyMeters === null ? null : Number(location.accuracyMeters),
  recordedAt: location.recordedAt.toISOString(),
  receivedAt: location.receivedAt.toISOString(),
} : null

const toOrderDto = (assignment: Awaited<ReturnType<typeof listPortalAssignments>>[number]) => ({
  assignmentId: assignment.id,
  assignmentStatus: assignment.status.toLowerCase(),
  id: assignment.order.id,
  referenceCode: assignment.order.referenceCode,
  customerName: assignment.order.customerName,
  pickup: {
    label: assignment.order.pickupLabel,
    latitude: assignment.order.pickupLatitude === null ? null : Number(assignment.order.pickupLatitude),
    longitude: assignment.order.pickupLongitude === null ? null : Number(assignment.order.pickupLongitude),
  },
  dropoff: {
    label: assignment.order.dropoffLabel,
    latitude: assignment.order.dropoffLatitude === null ? null : Number(assignment.order.dropoffLatitude),
    longitude: assignment.order.dropoffLongitude === null ? null : Number(assignment.order.dropoffLongitude),
  },
  priority: assignment.order.priority.toLowerCase(),
  status: assignment.order.status.toLowerCase(),
  requestedAt: assignment.order.requestedAt.toISOString(),
  estimatedDeliveryMinutes: assignment.order.estimatedDeliveryMinutes,
  version: assignment.order.version,
  deliveryProof: assignment.order.deliveryProof ? {
    id: assignment.order.deliveryProof.id,
    recipientName: assignment.order.deliveryProof.recipientName,
    completedAt: assignment.order.deliveryProof.completedAt.toISOString(),
    notes: assignment.order.deliveryProof.notes,
    hasPhoto: Boolean(assignment.order.deliveryProof.photoStorageKey),
    hasSignature: Boolean(assignment.order.deliveryProof.signatureStorageKey),
  } : null,
  deliveryExceptions: assignment.order.deliveryExceptions.map((exception) => ({
    id: exception.id,
    reason: exception.reason.toLowerCase(),
    notes: exception.notes,
    retryScheduledAt: exception.retryScheduledAt?.toISOString() ?? null,
    resolvedAt: exception.resolvedAt?.toISOString() ?? null,
    createdAt: exception.createdAt.toISOString(),
  })),
})

export async function getDriverPortal(context: AuthenticationContext) {
  const driverId = requireDriverId(context)
  const driver = await findPortalDriver(prisma, context.user.organization.id, driverId)
  if (!driver) throw driverNotFound()

  return {
    driver: {
      id: driver.id,
      name: driver.name,
      referenceCode: driver.referenceCode,
      isActive: driver.isActive,
      isOnDuty: driver.isOnDuty,
      status: driver.status.toLowerCase(),
      vehicleLabel: driver.vehicleLabel,
      vehicleType: driver.vehicleType,
      currentLocation: toLocationDto(driver.currentLocation),
    },
    orders: driver.assignments.map(toOrderDto),
  }
}

export async function startDriverDuty(context: AuthenticationContext, requestId: string) {
  const driverId = requireDriverId(context)
  return prisma.$transaction(async (transaction) => {
    const driver = await findPortalDriver(transaction, context.user.organization.id, driverId)
    if (!driver) throw driverNotFound()
    if (!driver.isActive) {
      throw new AppError({ code: 'DRIVER_INACTIVE', message: 'An inactive driver cannot start duty.', statusCode: 409 })
    }

    if (!driver.isOnDuty) {
      await updateDriverDuty(transaction, context.user.organization.id, driverId, {
        isOnDuty: true,
        status: driver.status === DriverStatus.ON_TRIP ? DriverStatus.ON_TRIP : DriverStatus.AVAILABLE,
      })
      await createAuditLog(transaction, {
        organizationId: context.user.organization.id,
        actorUserId: context.user.id,
        action: 'driver.duty_started',
        entityType: 'driver',
        entityId: driverId,
        requestId,
      })
    }

    const updated = await findPortalDriver(transaction, context.user.organization.id, driverId)
    if (!updated) throw driverNotFound()
    return {
      driverId,
      isOnDuty: updated.isOnDuty,
      status: updated.status.toLowerCase(),
      currentLocation: toLocationDto(updated.currentLocation),
    }
  })
}

export async function endDriverDuty(context: AuthenticationContext, requestId: string) {
  const driverId = requireDriverId(context)
  return prisma.$transaction(async (transaction) => {
    const driver = await findPortalDriver(transaction, context.user.organization.id, driverId)
    if (!driver) throw driverNotFound()

    const activeAssignments = await countActivePortalAssignments(transaction, driverId)
    if (activeAssignments > 0) {
      throw new AppError({
        code: 'DRIVER_HAS_ACTIVE_ASSIGNMENTS',
        message: 'Complete or cancel active assignments before ending duty.',
        statusCode: 409,
      })
    }

    if (driver.isOnDuty || driver.status !== DriverStatus.OFFLINE) {
      await updateDriverDuty(transaction, context.user.organization.id, driverId, {
        isOnDuty: false,
        status: DriverStatus.OFFLINE,
      })
      await createAuditLog(transaction, {
        organizationId: context.user.organization.id,
        actorUserId: context.user.id,
        action: 'driver.duty_ended',
        entityType: 'driver',
        entityId: driverId,
        requestId,
      })
    }

    return { driverId, isOnDuty: false, status: 'offline' as const }
  })
}

export async function recordDriverLocation(context: AuthenticationContext, input: DriverLocationInput) {
  const driverId = requireDriverId(context)
  const recordedAt = new Date(input.recordedAt)
  if (recordedAt.getTime() > Date.now() + maximumFutureClockSkewMilliseconds) {
    throw new AppError({ code: 'LOCATION_TIME_INVALID', message: 'Location timestamp is too far in the future.', statusCode: 422 })
  }

  return prisma.$transaction(async (transaction) => {
    const driver = await findPortalDriver(transaction, context.user.organization.id, driverId)
    if (!driver) throw driverNotFound()
    if (!driver.isActive) {
      throw new AppError({ code: 'DRIVER_INACTIVE', message: 'An inactive driver cannot send location.', statusCode: 409 })
    }
    if (!driver.isOnDuty) {
      throw new AppError({ code: 'DRIVER_OFF_DUTY', message: 'Start duty before sharing location.', statusCode: 409 })
    }
    if (driver.currentLocation && recordedAt <= driver.currentLocation.recordedAt) {
      throw new AppError({ code: 'LOCATION_OUT_OF_ORDER', message: 'An older location cannot replace the current position.', statusCode: 409 })
    }

    const receivedAt = new Date()
    const location = {
      organizationId: context.user.organization.id,
      driverId,
      latitude: input.latitude,
      longitude: input.longitude,
      accuracyMeters: input.accuracyMeters ?? null,
      recordedAt,
      receivedAt,
    }
    await createLocationHistory(transaction, location)
    const currentLocation = await upsertCurrentLocation(transaction, location)

    return {
      driverId,
      latitude: Number(currentLocation.latitude),
      longitude: Number(currentLocation.longitude),
      accuracyMeters: currentLocation.accuracyMeters === null ? null : Number(currentLocation.accuracyMeters),
      recordedAt: currentLocation.recordedAt.toISOString(),
      receivedAt: currentLocation.receivedAt.toISOString(),
    }
  })
}

export async function getDriverOrders(context: AuthenticationContext) {
  const driverId = requireDriverId(context)
  const assignments = await listPortalAssignments(prisma, context.user.organization.id, driverId)
  return assignments.map(toOrderDto)
}

export async function getDriverOrder(context: AuthenticationContext, orderId: string) {
  const driverId = requireDriverId(context)
  const assignment = await findPortalAssignmentByOrder(prisma, context.user.organization.id, driverId, orderId)
  if (!assignment) {
    throw new AppError({ code: 'DRIVER_ORDER_NOT_FOUND', message: 'Assigned order was not found.', statusCode: 404 })
  }

  return {
    ...toOrderDto(assignment),
    history: assignment.order.deliveryEvents.map((event) => ({
      id: event.id,
      type: event.type.toLowerCase(),
      fromStatus: event.fromStatus?.toLowerCase() ?? null,
      toStatus: event.toStatus?.toLowerCase() ?? null,
      note: event.note,
      occurredAt: event.occurredAt.toISOString(),
    })),
  }
}

export async function acceptOwnAssignment(context: AuthenticationContext, orderId: string, requestId: string) {
  const driverId = requireDriverId(context)
  const result = await prisma.$transaction(async (transaction) => {
    const assignment = await transaction.assignment.findFirst({
      where: {
        organizationId: context.user.organization.id,
        driverId,
        orderId,
        status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] },
      },
      include: { order: true },
    })
    if (!assignment) throw new AppError({ code: 'NO_ACTIVE_ASSIGNMENT', message: 'No active assignment for this order.', statusCode: 404 })

    if (assignment.status === AssignmentStatus.ACTIVE) throw new AppError({ code: 'ALREADY_ACCEPTED', message: 'Assignment already accepted.', statusCode: 409 })

    // Optimistic guard: only the request that moves APPROVED -> ACTIVE wins.
    const accepted = await transaction.assignment.updateMany({
      where: { id: assignment.id, organizationId: context.user.organization.id, status: AssignmentStatus.APPROVED },
      data: { status: AssignmentStatus.ACTIVE, version: { increment: 1 } },
    })
    if (accepted.count !== 1) {
      const current = await transaction.assignment.findFirst({ where: { id: assignment.id }, select: { status: true } })
      if (current?.status === AssignmentStatus.ACTIVE) throw new AppError({ code: 'ALREADY_ACCEPTED', message: 'Assignment already accepted.', statusCode: 409 })
      throw new AppError({ code: 'ASSIGNMENT_STATE_CONFLICT', message: 'Assignment changed during acceptance. Refresh and retry.', statusCode: 409 })
    }

    const updatedOrder = await transaction.order.updateMany({
      where: { id: orderId, organizationId: context.user.organization.id },
      data: { status: OrderStatus.ASSIGNED, version: { increment: 1 } },
    })
    if (updatedOrder.count !== 1) throw new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })

    const updatedAssignment = await transaction.assignment.findFirst({
      where: { id: assignment.id },
      include: { order: true },
    })

    if (!updatedAssignment) throw new AppError({ code: 'ASSIGNMENT_NOT_FOUND', message: 'Assignment not found after update.', statusCode: 500 })

    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'driver.assignment_accepted',
      entityType: 'assignment',
      entityId: updatedAssignment.id,
      requestId,
      details: {
        orderId: updatedAssignment.orderId,
        driverId,
        previousStatus: AssignmentStatus.APPROVED.toLowerCase(),
        newStatus: AssignmentStatus.ACTIVE.toLowerCase(),
        orderStatus: updatedAssignment.order.status.toLowerCase(),
        orderVersion: updatedAssignment.order.version,
      },
    })

    return {
      assignmentId: updatedAssignment.id,
      orderId: updatedAssignment.orderId,
      status: updatedAssignment.status.toLowerCase(),
      orderStatus: updatedAssignment.order.status.toLowerCase(),
      version: updatedAssignment.order.version,
    }
  })
  await notifyOrganizationRoles({
    organizationId: context.user.organization.id,
    type: NotificationType.ASSIGNMENT_ACCEPTED,
    title: 'Assignment accepted',
    message: `Driver accepted assignment ${orderId}.`,
    dedupeKey: `assignment-accepted:${orderId}:${driverId}`,
    resourceType: 'order',
    resourceId: orderId,
  }, [UserRole.ADMIN, UserRole.DISPATCHER])
  return result
}

export async function rejectOwnAssignment(context: AuthenticationContext, orderId: string, requestId: string) {
  const driverId = requireDriverId(context)
  const result = await prisma.$transaction(async (transaction) => {
    const assignment = await transaction.assignment.findFirst({
      where: {
        organizationId: context.user.organization.id,
        driverId,
        orderId,
        status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.REJECTED] },
      },
    })
    if (!assignment) throw new AppError({ code: 'NO_ACTIVE_ASSIGNMENT', message: 'No active assignment for this order.', statusCode: 404 })

    if (assignment.status === AssignmentStatus.REJECTED) throw new AppError({ code: 'ALREADY_REJECTED', message: 'Assignment already rejected.', statusCode: 409 })

    // Optimistic guard: only the request that moves APPROVED -> REJECTED wins.
    const rejected = await transaction.assignment.updateMany({
      where: { id: assignment.id, organizationId: context.user.organization.id, status: AssignmentStatus.APPROVED },
      data: { status: AssignmentStatus.REJECTED, version: { increment: 1 } },
    })
    if (rejected.count !== 1) {
      const current = await transaction.assignment.findFirst({ where: { id: assignment.id }, select: { status: true } })
      if (current?.status === AssignmentStatus.REJECTED) throw new AppError({ code: 'ALREADY_REJECTED', message: 'Assignment already rejected.', statusCode: 409 })
      throw new AppError({ code: 'ASSIGNMENT_STATE_CONFLICT', message: 'Assignment changed during rejection. Refresh and retry.', statusCode: 409 })
    }

    const updatedOrder = await transaction.order.updateMany({
      where: { id: orderId, organizationId: context.user.organization.id },
      data: { status: OrderStatus.UNASSIGNED, version: { increment: 1 } },
    })
    if (updatedOrder.count !== 1) throw new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })

    const updatedAssignment = await transaction.assignment.findFirst({
      where: { id: assignment.id },
      include: { order: true },
    })

    if (!updatedAssignment) throw new AppError({ code: 'ASSIGNMENT_NOT_FOUND', message: 'Assignment not found after update.', statusCode: 500 })

    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'driver.assignment_rejected',
      entityType: 'assignment',
      entityId: updatedAssignment.id,
      requestId,
      details: {
        orderId: updatedAssignment.orderId,
        driverId,
        previousStatus: AssignmentStatus.APPROVED.toLowerCase(),
        newStatus: AssignmentStatus.REJECTED.toLowerCase(),
        orderStatus: updatedAssignment.order?.status?.toLowerCase() ?? 'unassigned',
        orderVersion: updatedAssignment.order?.version ?? 1,
      },
    })

    return {
      assignmentId: updatedAssignment.id,
      orderId: updatedAssignment.orderId,
      status: updatedAssignment.status.toLowerCase(),
      orderStatus: updatedAssignment.order?.status?.toLowerCase() ?? 'unassigned',
      version: updatedAssignment.order?.version ?? 1,
    }
  })
  await notifyOrganizationRoles({
    organizationId: context.user.organization.id,
    type: NotificationType.ASSIGNMENT_REJECTED,
    title: 'Assignment rejected',
    message: `Driver rejected assignment ${orderId}; dispatcher review is required.`,
    dedupeKey: `assignment-rejected:${orderId}:${driverId}`,
    resourceType: 'order',
    resourceId: orderId,
  }, [UserRole.ADMIN, UserRole.DISPATCHER])
  return result
}
