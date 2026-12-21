import { env } from '../config/env.js'
import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { AssignmentStatus, DeliveryEventType, DriverStatus, OrderPriority, OrderStatus, UserRole } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { countOtherActiveDriverAssignments, createDeliveryEvent, createOrderRecord, findActiveAssignment, findOrderById, listOrders, updateAssignmentStatus, updateDriverStatus, updateOrderRecord } from '../repositories/order.repository.js'
import { createLocationHistory, upsertCurrentLocation } from '../repositories/driver-portal.repository.js'
import type { AuthenticationContext } from '../types/auth.js'
import { hasPrismaErrorCode } from '../utils/prisma-error.js'
import { createReferenceCode } from '../utils/reference-code.js'
import type { CreateOrderInput, OrderListQuery, UpdateOrderInput } from '../validators/order.validators.js'

const apiToOrderPriority = {
  normal: OrderPriority.NORMAL,
  high: OrderPriority.HIGH,
  urgent: OrderPriority.URGENT,
} as const

const apiToOrderStatus = {
  unassigned: OrderStatus.UNASSIGNED,
  assigned: OrderStatus.ASSIGNED,
  in_transit: OrderStatus.IN_TRANSIT,
  delivered: OrderStatus.DELIVERED,
  cancelled: OrderStatus.CANCELLED,
  failed: OrderStatus.FAILED,
} as const

type OrderListRecord = Awaited<ReturnType<typeof listOrders>>['items'][number]
type OrderDetailsRecord = NonNullable<Awaited<ReturnType<typeof findOrderById>>>

const orderNotFound = () => new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })
const versionConflict = () => new AppError({ code: 'ORDER_VERSION_CONFLICT', message: 'Order data changed. Refresh and try again.', statusCode: 409 })

const toOrderDto = (order: OrderListRecord | OrderDetailsRecord) => {
  const activeAssignment = order.assignments.find((assignment) => assignment.status === AssignmentStatus.APPROVED || assignment.status === AssignmentStatus.ACTIVE)
  return {
    id: order.id,
    referenceCode: order.referenceCode,
    customerName: order.customerName,
    pickup: {
      label: order.pickupLabel,
      latitude: order.pickupLatitude === null ? null : Number(order.pickupLatitude),
      longitude: order.pickupLongitude === null ? null : Number(order.pickupLongitude),
    },
    dropoff: {
      label: order.dropoffLabel,
      latitude: order.dropoffLatitude === null ? null : Number(order.dropoffLatitude),
      longitude: order.dropoffLongitude === null ? null : Number(order.dropoffLongitude),
    },
    priority: order.priority.toLowerCase(),
    status: order.status.toLowerCase(),
    requestedAt: order.requestedAt.toISOString(),
    promisedDeliveryAt: order.promisedDeliveryAt?.toISOString() ?? null,
    estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    cancellationReason: order.cancellationReason,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    deliveryProof: order.deliveryProof ? {
      id: order.deliveryProof.id,
      recipientName: order.deliveryProof.recipientName,
      completedAt: order.deliveryProof.completedAt.toISOString(),
      notes: order.deliveryProof.notes,
      hasPhoto: Boolean(order.deliveryProof.photoStorageKey),
      hasSignature: Boolean(order.deliveryProof.signatureStorageKey),
    } : null,
    deliveryExceptions: order.deliveryExceptions.map((exception) => ({
      id: exception.id,
      reason: exception.reason.toLowerCase(),
      notes: exception.notes,
      retryScheduledAt: exception.retryScheduledAt?.toISOString() ?? null,
      resolvedAt: exception.resolvedAt?.toISOString() ?? null,
      createdAt: exception.createdAt.toISOString(),
    })),
    assignedDriver: activeAssignment ? {
      id: activeAssignment.driver.id,
      referenceCode: activeAssignment.driver.referenceCode,
      name: activeAssignment.driver.name,
    } : null,
    version: order.version,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    ...('deliveryEvents' in order ? {
      history: order.deliveryEvents.map((event) => ({
        id: event.id,
        type: event.type.toLowerCase(),
        fromStatus: event.fromStatus?.toLowerCase() ?? null,
        toStatus: event.toStatus?.toLowerCase() ?? null,
        note: event.note,
        occurredAt: event.occurredAt.toISOString(),
      })),
    } : {}),
  }
}

function validatePromisedDelivery(promisedDeliveryAt: string): Date
function validatePromisedDelivery(promisedDeliveryAt: null): null
function validatePromisedDelivery(promisedDeliveryAt: undefined): undefined
function validatePromisedDelivery(promisedDeliveryAt: string | null | undefined) {
  if (promisedDeliveryAt === undefined || promisedDeliveryAt === null) return promisedDeliveryAt
  const promised = new Date(promisedDeliveryAt)
  if (promised <= new Date()) {
    throw new AppError({ code: 'INVALID_PROMISED_DELIVERY_TIME', message: 'Promised delivery time must be in the future.', statusCode: 422 })
  }
  return promised
}

export async function getOrders(context: AuthenticationContext, query: OrderListQuery) {
  const result = await listOrders({
    organizationId: context.user.organization.id,
    page: query.page,
    pageSize: query.pageSize,
    ...(query.search === undefined ? {} : { search: query.search }),
    ...(query.status === undefined ? {} : { status: apiToOrderStatus[query.status] }),
    ...(query.priority === undefined ? {} : { priority: apiToOrderPriority[query.priority] }),
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
  })
  return { items: result.items.map(toOrderDto), total: result.total }
}

export async function getOrder(context: AuthenticationContext, orderId: string) {
  const order = await findOrderById(prisma, context.user.organization.id, orderId)
  if (!order) throw orderNotFound()
  return toOrderDto(order)
}

export async function createOrder(context: AuthenticationContext, input: CreateOrderInput, requestId: string) {
  const requestedAt = new Date()
  // Orders without an explicit promise receive a demo service-level target. An explicit null
  // remains null so callers can still create an order that requires dispatcher review.
  const defaultPromisedAt = new Date(requestedAt.getTime() + (input.estimatedDeliveryMinutes + 60) * 60 * 1000)
  const promisedDeliveryAt = input.promisedDeliveryAt === undefined ? defaultPromisedAt : validatePromisedDelivery(input.promisedDeliveryAt)
  try {
    return await prisma.$transaction(async (transaction) => {
      const order = await createOrderRecord(transaction, {
        organizationId: context.user.organization.id,
        referenceCode: createReferenceCode('DQ'),
        customerName: input.customerName,
        pickupLabel: input.pickup.label,
        pickupLatitude: input.pickup.latitude ?? null,
        pickupLongitude: input.pickup.longitude ?? null,
        dropoffLabel: input.dropoff.label,
        dropoffLatitude: input.dropoff.latitude ?? null,
        dropoffLongitude: input.dropoff.longitude ?? null,
        priority: apiToOrderPriority[input.priority],
        status: OrderStatus.UNASSIGNED,
        requestedAt,
        promisedDeliveryAt,
        estimatedDeliveryMinutes: input.estimatedDeliveryMinutes,
      })

      await createDeliveryEvent(transaction, {
        organizationId: context.user.organization.id,
        orderId: order.id,
        actorUserId: context.user.id,
        type: DeliveryEventType.ORDER_CREATED,
        toStatus: OrderStatus.UNASSIGNED,
        occurredAt: requestedAt,
      })
      await createAuditLog(transaction, {
        organizationId: context.user.organization.id,
        actorUserId: context.user.id,
        action: 'order.created',
        entityType: 'order',
        entityId: order.id,
        requestId,
        details: { referenceCode: order.referenceCode },
      })

      const created = await findOrderById(transaction, context.user.organization.id, order.id)
      if (!created) throw orderNotFound()
      return toOrderDto(created)
    })
  } catch (error) {
    if (hasPrismaErrorCode(error, 'P2002')) {
      throw new AppError({ code: 'ORDER_CONFLICT', message: 'An order reference conflict occurred. Try again.', statusCode: 409 })
    }
    throw error
  }
}

export async function updateOrder(context: AuthenticationContext, orderId: string, input: UpdateOrderInput, requestId: string) {
  return prisma.$transaction(async (transaction) => {
    const current = await findOrderById(transaction, context.user.organization.id, orderId)
    if (!current) throw orderNotFound()
    if (current.version !== input.version) throw versionConflict()
    if (current.status !== OrderStatus.UNASSIGNED) {
      throw new AppError({ code: 'ORDER_NOT_EDITABLE', message: 'Only unassigned orders can be edited.', statusCode: 409 })
    }

    const updated = await updateOrderRecord(transaction, context.user.organization.id, orderId, input.version, {
      ...(input.customerName === undefined ? {} : { customerName: input.customerName }),
      ...(input.pickup === undefined ? {} : { pickupLabel: input.pickup.label, pickupLatitude: input.pickup.latitude ?? null, pickupLongitude: input.pickup.longitude ?? null }),
      ...(input.dropoff === undefined ? {} : { dropoffLabel: input.dropoff.label, dropoffLatitude: input.dropoff.latitude ?? null, dropoffLongitude: input.dropoff.longitude ?? null }),
      ...(input.priority === undefined ? {} : { priority: apiToOrderPriority[input.priority] }),
      ...(input.estimatedDeliveryMinutes === undefined ? {} : { estimatedDeliveryMinutes: input.estimatedDeliveryMinutes }),
      ...(input.promisedDeliveryAt === undefined ? {} : { promisedDeliveryAt: input.promisedDeliveryAt === null ? null : validatePromisedDelivery(input.promisedDeliveryAt) }),
    })
    if (updated.count !== 1) throw versionConflict()

    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'order.updated',
      entityType: 'order',
      entityId: orderId,
      requestId,
      details: { fields: Object.keys(input).filter((key) => key !== 'version') },
    })
    const order = await findOrderById(transaction, context.user.organization.id, orderId)
    if (!order) throw orderNotFound()
    return toOrderDto(order)
  })
}

export async function cancelOrder(context: AuthenticationContext, orderId: string, version: number, reason: string, requestId: string) {
  return prisma.$transaction(async (transaction) => {
    const current = await findOrderById(transaction, context.user.organization.id, orderId)
    if (!current) throw orderNotFound()
    if (current.version !== version) throw versionConflict()
    if (current.status !== OrderStatus.UNASSIGNED && current.status !== OrderStatus.ASSIGNED) {
      throw new AppError({ code: 'ORDER_CANNOT_BE_CANCELLED', message: 'Only unassigned or assigned orders can be cancelled.', statusCode: 409 })
    }

    const occurredAt = new Date()
    const assignment = await findActiveAssignment(transaction, orderId)
    if (assignment) {
      await updateAssignmentStatus(transaction, assignment.id, AssignmentStatus.CANCELLED, { cancelledAt: occurredAt, cancellationReason: reason })
      const remaining = await countOtherActiveDriverAssignments(transaction, assignment.driverId, assignment.id)
      if (remaining === 0) await updateDriverStatus(transaction, assignment.driverId, DriverStatus.AVAILABLE)
    }

    const updated = await updateOrderRecord(transaction, context.user.organization.id, orderId, version, {
      status: OrderStatus.CANCELLED,
      cancelledAt: occurredAt,
      cancellationReason: reason,
    })
    if (updated.count !== 1) throw versionConflict()

    await createDeliveryEvent(transaction, {
      organizationId: context.user.organization.id,
      orderId,
      ...(assignment ? { assignmentId: assignment.id } : {}),
      actorUserId: context.user.id,
      type: DeliveryEventType.CANCELLED,
      fromStatus: current.status,
      toStatus: OrderStatus.CANCELLED,
      note: reason,
      occurredAt,
    })
    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'order.cancelled',
      entityType: 'order',
      entityId: orderId,
      requestId,
      details: { reason },
    })

    const order = await findOrderById(transaction, context.user.organization.id, orderId)
    if (!order) throw orderNotFound()
    return toOrderDto(order)
  })
}

export async function transitionOrder(
  context: AuthenticationContext,
  orderId: string,
  version: number,
  targetStatus: 'in_transit' | 'delivered',
  note: string | undefined,
  requestId: string,
  simulatedAt?: Date,
  driverLocation?: { latitude: number; longitude: number; label?: string | undefined },
) {
  if ((simulatedAt !== undefined || driverLocation !== undefined) && env.NODE_ENV === 'production' && !env.ALLOW_SIMULATION_ENDPOINTS) {
    throw new AppError({
      code: 'SIMULATION_DISABLED_IN_PRODUCTION',
      message: 'Simulation fields are disabled in production.',
      statusCode: 403,
    })
  }

  return prisma.$transaction(async (transaction) => {
    const current = await findOrderById(transaction, context.user.organization.id, orderId)
    if (!current) throw orderNotFound()
    if (current.version !== version) throw versionConflict()

    const target = apiToOrderStatus[targetStatus]
    if (context.user.role === UserRole.DRIVER && target === OrderStatus.DELIVERED) {
      throw new AppError({ code: 'DELIVERY_PROOF_REQUIRED', message: 'Submit delivery proof to complete this delivery.', statusCode: 409 })
    }
    const allowed = (current.status === OrderStatus.ASSIGNED && target === OrderStatus.IN_TRANSIT)
      || (current.status === OrderStatus.IN_TRANSIT && target === OrderStatus.DELIVERED)
    if (!allowed) {
      throw new AppError({ code: 'ILLEGAL_ORDER_STATUS_TRANSITION', message: `Order cannot transition from ${current.status.toLowerCase()} to ${targetStatus}.`, statusCode: 409 })
    }

    const assignment = await findActiveAssignment(transaction, orderId)
    if (!assignment) {
      throw new AppError({ code: 'ACTIVE_ASSIGNMENT_REQUIRED', message: 'An active assignment is required for this transition.', statusCode: 409 })
    }
    if (context.user.role === UserRole.DRIVER && (!context.user.driverId || assignment.driverId !== context.user.driverId)) {
      throw new AppError({ code: 'DRIVER_ORDER_FORBIDDEN', message: 'This order is not assigned to the signed-in driver.', statusCode: 403 })
    }

    const occurredAt = simulatedAt ?? new Date()
    if (target === OrderStatus.DELIVERED && simulatedAt && assignment.startedAt && simulatedAt.getTime() < assignment.startedAt.getTime()) {
      throw new AppError({
        code: 'INVALID_SIMULATED_TIMESTAMP',
        message: 'Simulated delivery time cannot precede pickup start time.',
        statusCode: 422,
      })
    }
    if (target === OrderStatus.IN_TRANSIT) {
      await updateAssignmentStatus(transaction, assignment.id, AssignmentStatus.ACTIVE, { startedAt: occurredAt })
      await updateDriverStatus(transaction, assignment.driverId, DriverStatus.ON_TRIP)

      // Sync driver position to pickup coordinates or explicit driverLocation
      const targetLat = driverLocation?.latitude ?? (current.pickupLatitude !== null ? Number(current.pickupLatitude) : null)
      const targetLon = driverLocation?.longitude ?? (current.pickupLongitude !== null ? Number(current.pickupLongitude) : null)
      if (targetLat !== null && targetLon !== null) {
        const loc = {
          organizationId: context.user.organization.id,
          driverId: assignment.driverId,
          latitude: targetLat,
          longitude: targetLon,
          accuracyMeters: 5,
          recordedAt: occurredAt,
          receivedAt: new Date(),
        }
        await createLocationHistory(transaction, loc)
        await upsertCurrentLocation(transaction, loc)
      }
    } else {
      await updateAssignmentStatus(transaction, assignment.id, AssignmentStatus.COMPLETED, { completedAt: occurredAt })
      const remaining = await countOtherActiveDriverAssignments(transaction, assignment.driverId, assignment.id)
      if (remaining === 0) await updateDriverStatus(transaction, assignment.driverId, DriverStatus.AVAILABLE)

      // Sync driver position to dropoff coordinates or explicit driverLocation
      const targetLat = driverLocation?.latitude ?? (current.dropoffLatitude !== null ? Number(current.dropoffLatitude) : null)
      const targetLon = driverLocation?.longitude ?? (current.dropoffLongitude !== null ? Number(current.dropoffLongitude) : null)
      if (targetLat !== null && targetLon !== null) {
        const loc = {
          organizationId: context.user.organization.id,
          driverId: assignment.driverId,
          latitude: targetLat,
          longitude: targetLon,
          accuracyMeters: 5,
          recordedAt: occurredAt,
          receivedAt: new Date(),
        }
        await createLocationHistory(transaction, loc)
        await upsertCurrentLocation(transaction, loc)
      }
    }

    const updated = await updateOrderRecord(transaction, context.user.organization.id, orderId, version, {
      status: target,
      ...(target === OrderStatus.DELIVERED ? { deliveredAt: occurredAt } : {}),
    })
    if (updated.count !== 1) throw versionConflict()

    await createDeliveryEvent(transaction, {
      organizationId: context.user.organization.id,
      orderId,
      assignmentId: assignment.id,
      actorUserId: context.user.id,
      type: target === OrderStatus.DELIVERED ? DeliveryEventType.DELIVERED : DeliveryEventType.IN_TRANSIT,
      fromStatus: current.status,
      toStatus: target,
      ...(note === undefined ? {} : { note }),
      occurredAt,
    })
    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'order.status_changed',
      entityType: 'order',
      entityId: orderId,
      requestId,
      details: { from: current.status.toLowerCase(), to: targetStatus, simulated: Boolean(simulatedAt) },
    })

    const order = await findOrderById(transaction, context.user.organization.id, orderId)
    if (!order) throw orderNotFound()
    return toOrderDto(order)
  })
}
