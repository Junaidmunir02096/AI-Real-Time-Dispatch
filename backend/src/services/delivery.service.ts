import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { AssignmentStatus, DeliveryEventType, DeliveryFailureReason, DriverStatus, NotificationType, OrderStatus, UserRole } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { countOtherActiveDriverAssignments, createDeliveryEvent, updateAssignmentStatus, updateDriverStatus } from '../repositories/order.repository.js'
import { createDeliveryException, createDeliveryProof, findDeliveryOrder, findDriverDeliveryAssignment, findLatestOpenException, updateDeliveryOrder } from '../repositories/delivery.repository.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { DeliveryFailureInput, DeliveryProofInput, DeliveryRetryInput } from '../validators/delivery.validators.js'
import { readPrivateEvidence, removePrivateEvidence, savePrivateEvidence } from '../utils/private-evidence-storage.js'
import { hasPrismaErrorCode } from '../utils/prisma-error.js'
import { notifyOrganizationRoles } from './notification.service.js'

const proofNotFound = () => new AppError({ code: 'DELIVERY_PROOF_NOT_FOUND', message: 'Delivery proof was not found.', statusCode: 404 })
const mapReason = (reason: DeliveryFailureInput['reason']) => ({
  recipient_unavailable: DeliveryFailureReason.RECIPIENT_UNAVAILABLE,
  incorrect_address: DeliveryFailureReason.INCORRECT_ADDRESS,
  customer_refused: DeliveryFailureReason.CUSTOMER_REFUSED,
  other: DeliveryFailureReason.OTHER,
}[reason])

function proofDto(proof: NonNullable<Awaited<ReturnType<typeof findDeliveryOrder>>>['deliveryProof']) {
  if (!proof) return null
  return {
    id: proof.id,
    recipientName: proof.recipientName,
    completedAt: proof.completedAt.toISOString(),
    notes: proof.notes,
    submittedByUserId: proof.submittedByUserId,
    hasPhoto: Boolean(proof.photoStorageKey),
    hasSignature: Boolean(proof.signatureStorageKey),
  }
}

function orderDeliveryDto(order: NonNullable<Awaited<ReturnType<typeof findDeliveryOrder>>>) {
  return {
    orderId: order.id,
    referenceCode: order.referenceCode,
    status: order.status.toLowerCase(),
    proof: proofDto(order.deliveryProof),
    exceptions: order.deliveryExceptions.map((exception) => ({
      id: exception.id,
      reason: exception.reason.toLowerCase(),
      notes: exception.notes,
      retryScheduledAt: exception.retryScheduledAt?.toISOString() ?? null,
      resolvedAt: exception.resolvedAt?.toISOString() ?? null,
      createdAt: exception.createdAt.toISOString(),
    })),
    history: order.deliveryExceptions.map((exception) => ({
      type: 'delivery_failed',
      reason: exception.reason.toLowerCase(),
      occurredAt: exception.createdAt.toISOString(),
      notes: exception.notes,
    })),
  }
}

export async function submitDeliveryProof(context: AuthenticationContext, orderId: string, input: DeliveryProofInput, requestId: string) {
  if (context.user.role !== UserRole.DRIVER || !context.user.driverId) {
    throw new AppError({ code: 'DRIVER_ORDER_FORBIDDEN', message: 'Only the assigned driver can submit delivery proof.', statusCode: 403 })
  }

  const savedKeys: string[] = []
  try {
    const existingOrder = await findDeliveryOrder(prisma, context.user.organization.id, orderId)
    if (!existingOrder || !existingOrder.assignments.some((assignment) => assignment.driverId === context.user.driverId)) {
      throw new AppError({ code: 'DRIVER_ORDER_FORBIDDEN', message: 'This order is not assigned to the signed-in driver.', statusCode: 403 })
    }
    if (existingOrder.deliveryProof) {
      throw new AppError({ code: 'DELIVERY_ALREADY_COMPLETED', message: 'This delivery already has proof submitted.', statusCode: 409 })
    }
    const assignment = await findDriverDeliveryAssignment(prisma, context.user.organization.id, context.user.driverId, orderId)
    if (!assignment) throw new AppError({ code: 'DRIVER_ORDER_FORBIDDEN', message: 'This order is not assigned to the signed-in driver.', statusCode: 403 })
    if (assignment.order.status !== OrderStatus.IN_TRANSIT) {
      throw new AppError({ code: 'DELIVERY_NOT_IN_PROGRESS', message: 'Only an in-transit order can be completed.', statusCode: 409 })
    }

    const photo = input.photo ? await savePrivateEvidence(input.photo, context.user.organization.id, orderId) : null
    const signature = input.signature ? await savePrivateEvidence(input.signature, context.user.organization.id, orderId) : null
    if (photo) savedKeys.push(photo.key)
    if (signature) savedKeys.push(signature.key)

    const result = await prisma.$transaction(async (transaction) => {
      const current = await findDriverDeliveryAssignment(transaction, context.user.organization.id, context.user.driverId as string, orderId)
      if (!current || current.order.status !== OrderStatus.IN_TRANSIT) {
        throw new AppError({ code: 'DELIVERY_ALREADY_COMPLETED', message: 'This delivery has already been completed or is no longer active.', statusCode: 409 })
      }

      const completedAt = new Date()
      const proof = await createDeliveryProof(transaction, {
        organizationId: context.user.organization.id,
        orderId,
        assignmentId: current.id,
        submittedByUserId: context.user.id,
        recipientName: input.recipientName,
        completedAt,
        notes: input.notes ?? null,
        ...(photo ? { photoStorageKey: photo.key, photoContentType: photo.contentType, photoSizeBytes: photo.sizeBytes } : {}),
        ...(signature ? { signatureStorageKey: signature.key, signatureContentType: signature.contentType, signatureSizeBytes: signature.sizeBytes } : {}),
      })
      await updateAssignmentStatus(transaction, current.id, AssignmentStatus.COMPLETED, { completedAt })
      const remaining = await countOtherActiveDriverAssignments(transaction, current.driverId, current.id)
      if (remaining === 0) await updateDriverStatus(transaction, current.driverId, DriverStatus.AVAILABLE)
      const updated = await updateDeliveryOrder(transaction, context.user.organization.id, orderId, current.order.version, OrderStatus.DELIVERED)
      if (updated.count !== 1) throw new AppError({ code: 'ORDER_VERSION_CONFLICT', message: 'Order data changed. Refresh and try again.', statusCode: 409 })
      await createDeliveryEvent(transaction, {
        organizationId: context.user.organization.id,
        orderId,
        assignmentId: current.id,
        actorUserId: context.user.id,
        type: DeliveryEventType.DELIVERED,
        fromStatus: OrderStatus.IN_TRANSIT,
        toStatus: OrderStatus.DELIVERED,
        ...(input.notes === undefined ? {} : { note: input.notes }),
        metadata: { proofId: proof.id, serverCompletedAt: completedAt.toISOString() },
        occurredAt: completedAt,
      })
      await createAuditLog(transaction, {
        organizationId: context.user.organization.id,
        actorUserId: context.user.id,
        action: 'delivery.proof_submitted',
        entityType: 'delivery_proof',
        entityId: proof.id,
        requestId,
        details: { orderId, hasPhoto: Boolean(photo), hasSignature: Boolean(signature) },
      })
      return proof
    })
    await notifyOrganizationRoles({
      organizationId: context.user.organization.id,
      type: NotificationType.DELIVERY_COMPLETED,
      title: 'Delivery completed',
      message: `Order ${orderId} was completed and proof was recorded.`,
      dedupeKey: `delivery-completed:${orderId}`,
      resourceType: 'order',
      resourceId: orderId,
    }, [UserRole.ADMIN, UserRole.DISPATCHER])
    return { id: result.id, orderId, completedAt: result.completedAt.toISOString(), hasPhoto: Boolean(result.photoStorageKey), hasSignature: Boolean(result.signatureStorageKey) }
  } catch (error) {
    await Promise.all(savedKeys.map((key) => removePrivateEvidence(key)))
    if (hasPrismaErrorCode(error, 'P2002')) throw new AppError({ code: 'DELIVERY_ALREADY_COMPLETED', message: 'This delivery already has proof submitted.', statusCode: 409 })
    throw error
  }
}

export async function reportDeliveryFailure(context: AuthenticationContext, orderId: string, input: DeliveryFailureInput, requestId: string) {
  if (context.user.role !== UserRole.DRIVER || !context.user.driverId) throw new AppError({ code: 'DRIVER_ORDER_FORBIDDEN', message: 'Only the assigned driver can report a delivery failure.', statusCode: 403 })
  return prisma.$transaction(async (transaction) => {
    const assignment = await findDriverDeliveryAssignment(transaction, context.user.organization.id, context.user.driverId as string, orderId)
    if (!assignment) throw new AppError({ code: 'DRIVER_ORDER_FORBIDDEN', message: 'This order is not assigned to the signed-in driver.', statusCode: 403 })
    if (assignment.order.status !== OrderStatus.IN_TRANSIT) throw new AppError({ code: 'DELIVERY_NOT_IN_PROGRESS', message: 'Only an in-transit order can be marked failed.', statusCode: 409 })
    const occurredAt = new Date()
    const exception = await createDeliveryException(transaction, {
      organizationId: context.user.organization.id,
      orderId,
      assignmentId: assignment.id,
      reportedByUserId: context.user.id,
      reason: mapReason(input.reason),
      notes: input.notes ?? null,
      createdAt: occurredAt,
    })
    await updateAssignmentStatus(transaction, assignment.id, AssignmentStatus.CANCELLED, { cancelledAt: occurredAt, cancellationReason: input.notes ?? input.reason })
    const remaining = await countOtherActiveDriverAssignments(transaction, assignment.driverId, assignment.id)
    if (remaining === 0) await updateDriverStatus(transaction, assignment.driverId, DriverStatus.AVAILABLE)
    const updated = await updateDeliveryOrder(transaction, context.user.organization.id, orderId, assignment.order.version, OrderStatus.FAILED)
    if (updated.count !== 1) throw new AppError({ code: 'ORDER_VERSION_CONFLICT', message: 'Order data changed. Refresh and try again.', statusCode: 409 })
    await createDeliveryEvent(transaction, {
      organizationId: context.user.organization.id,
      orderId,
      assignmentId: assignment.id,
      actorUserId: context.user.id,
      type: DeliveryEventType.DELIVERY_FAILED,
      fromStatus: OrderStatus.IN_TRANSIT,
      toStatus: OrderStatus.FAILED,
      ...(input.notes === undefined ? {} : { note: input.notes }),
      metadata: { reason: input.reason },
      occurredAt,
    })
    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'delivery.failed',
      entityType: 'delivery_exception',
      entityId: exception.id,
      requestId,
      details: { orderId, reason: input.reason },
    })
    return { id: exception.id, orderId, status: 'failed', reason: input.reason, occurredAt: occurredAt.toISOString() }
  })
}

export async function retryDelivery(context: AuthenticationContext, orderId: string, input: DeliveryRetryInput, requestId: string) {
  return prisma.$transaction(async (transaction) => {
    const order = await findDeliveryOrder(transaction, context.user.organization.id, orderId)
    if (!order) throw new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })
    if (order.status !== OrderStatus.FAILED) throw new AppError({ code: 'DELIVERY_RETRY_NOT_ALLOWED', message: 'Only failed deliveries can be rescheduled.', statusCode: 409 })
    const assignment = order.assignments[0]
    const exception = await findLatestOpenException(transaction, context.user.organization.id, orderId)
    if (!assignment || !exception) throw new AppError({ code: 'DELIVERY_EXCEPTION_NOT_FOUND', message: 'No open delivery exception was found.', statusCode: 409 })
    const scheduledAt = input.retryScheduledAt ? new Date(input.retryScheduledAt) : null
    if (scheduledAt && scheduledAt <= new Date()) throw new AppError({ code: 'INVALID_RETRY_TIME', message: 'Retry time must be in the future.', statusCode: 422 })
    await transaction.deliveryException.update({ where: { id: exception.id }, data: { resolvedAt: new Date(), retryScheduledAt: scheduledAt } })
    await transaction.assignment.update({ where: { id: assignment.id }, data: { status: AssignmentStatus.APPROVED, cancelledAt: null, cancellationReason: null, version: { increment: 1 } } })
    const updated = await updateDeliveryOrder(transaction, context.user.organization.id, orderId, order.version, OrderStatus.ASSIGNED)
    if (updated.count !== 1) throw new AppError({ code: 'ORDER_VERSION_CONFLICT', message: 'Order data changed. Refresh and try again.', statusCode: 409 })
    await createDeliveryEvent(transaction, {
      organizationId: context.user.organization.id,
      orderId,
      assignmentId: assignment.id,
      actorUserId: context.user.id,
      type: DeliveryEventType.DELIVERY_RETRY_SCHEDULED,
      fromStatus: OrderStatus.FAILED,
      toStatus: OrderStatus.ASSIGNED,
      metadata: { retryScheduledAt: scheduledAt?.toISOString() ?? null },
      occurredAt: new Date(),
    })
    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'delivery.retry_scheduled',
      entityType: 'order',
      entityId: orderId,
      requestId,
      details: { exceptionId: exception.id, retryScheduledAt: scheduledAt?.toISOString() ?? null },
    })
    return { orderId, status: 'assigned', retryScheduledAt: scheduledAt?.toISOString() ?? null }
  })
}

export async function getDeliveryDetails(context: AuthenticationContext, orderId: string) {
  const order = await findDeliveryOrder(prisma, context.user.organization.id, orderId)
  if (!order) throw new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })
  if (context.user.role === UserRole.DRIVER && order.assignments.every((assignment) => assignment.driverId !== context.user.driverId)) {
    throw new AppError({ code: 'DELIVERY_PROOF_FORBIDDEN', message: 'You do not have access to this delivery proof.', statusCode: 403 })
  }
  return orderDeliveryDto(order)
}

export async function getDeliveryEvidence(context: AuthenticationContext, orderId: string, kind: 'photo' | 'signature') {
  const order = await findDeliveryOrder(prisma, context.user.organization.id, orderId)
  if (!order) throw new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })
  if (context.user.role === UserRole.DRIVER && order.assignments.every((assignment) => assignment.driverId !== context.user.driverId)) throw new AppError({ code: 'DELIVERY_PROOF_FORBIDDEN', message: 'You do not have access to this delivery proof.', statusCode: 403 })
  const proof = order.deliveryProof
  if (!proof) throw proofNotFound()
  const key = kind === 'photo' ? proof.photoStorageKey : proof.signatureStorageKey
  const contentType = kind === 'photo' ? proof.photoContentType : proof.signatureContentType
  if (!key || !contentType) throw proofNotFound()
  return { bytes: await readPrivateEvidence(key), contentType }
}
