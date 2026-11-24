import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { AssignmentStatus, AutomationMode, AutomationWorkflowKey, DeliveryEventType, DispatchDecisionType, OrderStatus } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { evaluateGuardedDispatch } from './guarded-dispatch-engine.js'
import type { AuthenticationContext } from '../types/auth.js'
import { hasPrismaErrorCode } from '../utils/prisma-error.js'
import { createAndPublishNotification, NotificationType } from './notification.service.js'
import { broadcastOrderStatus } from '../realtime/realtime-server.js'

const policyDefaults = {
  maxPickupEtaMinutes: 45,
  maxActiveOrders: 3,
  locationFreshnessSeconds: 300,
}

type DispatchExecutionMode = 'dry_run' | 'manual' | 'auto'

const toResult = (orderId: string, mode: DispatchExecutionMode, evaluation: ReturnType<typeof evaluateGuardedDispatch>, assignment: { id: string; driverId: string; driverName: string; pickupEtaMinutes: number } | null) => ({
  orderId,
  mode,
  eligible: evaluation.eligible,
  assigned: Boolean(assignment),
  assignment: assignment ? { id: assignment.id, driverId: assignment.driverId, driverName: assignment.driverName, pickupEtaMinutes: assignment.pickupEtaMinutes } : null,
  reason: evaluation.reason,
  policies: evaluation.policies,
  candidates: evaluation.policies.workloadAware.candidates,
  ineligibleDrivers: evaluation.ineligibleDrivers,
  scoreMeaning: 'Lower score ranks eligible candidates; it is a heuristic rank, not a probability.',
  policyComparisonNote: 'Both policies apply the same hard eligibility gates. Nearest Eligible ranks by pickup ETA; DispatchIQ ranks by pickup ETA plus five minutes per active order. Lower is better; this is a heuristic rank, not a probability.',
})

async function evaluateOrder(context: AuthenticationContext, orderId: string, now: Date) {
  const organizationId = context.user.organization.id
  const [order, policy, drivers] = await prisma.$transaction([
    prisma.order.findFirst({ where: { id: orderId, organizationId }, select: { id: true, referenceCode: true, status: true, priority: true, pickupLatitude: true, pickupLongitude: true, promisedDeliveryAt: true, estimatedDeliveryMinutes: true, version: true, assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } }, select: { id: true } } } }),
    prisma.automationPolicy.findUnique({ where: { organizationId_workflow: { organizationId, workflow: AutomationWorkflowKey.SAFE_AUTOMATIC_ORDER_ASSIGNMENT } } }),
    prisma.driver.findMany({ where: { organizationId, isActive: true }, select: { id: true, name: true, status: true, isActive: true, isOnDuty: true, capacity: true, currentLocation: { select: { latitude: true, longitude: true, recordedAt: true } }, assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } }, select: { id: true } } } }),
  ])
  if (!order) throw new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })
  const rules = policy ? { maxPickupEtaMinutes: policy.maxPickupEtaMinutes, maxActiveOrders: policy.maxActiveOrders, locationFreshnessSeconds: policy.locationFreshnessSeconds } : policyDefaults
  const evaluation = evaluateGuardedDispatch({
    orderId: order.id,
    referenceCode: order.referenceCode,
    priority: order.priority.toLowerCase() as 'normal' | 'high' | 'urgent',
    pickupLatitude: order.pickupLatitude === null ? null : Number(order.pickupLatitude), pickupLongitude: order.pickupLongitude === null ? null : Number(order.pickupLongitude),
    promisedDeliveryAt: order.promisedDeliveryAt, estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
  }, drivers.map((driver) => ({
    driverId: driver.id, name: driver.name, status: driver.status.toLowerCase(), isActive: driver.isActive, isOnDuty: driver.isOnDuty, capacity: driver.capacity, activeOrderCount: driver.assignments.length,
    locationLatitude: driver.currentLocation ? Number(driver.currentLocation.latitude) : null, locationLongitude: driver.currentLocation ? Number(driver.currentLocation.longitude) : null, locationRecordedAt: driver.currentLocation?.recordedAt ?? null,
  })), rules, now)
  return { order, policy, evaluation }
}

export async function previewGuardedAssignment(context: AuthenticationContext, orderId: string, requestId: string) {
  const evaluated = await evaluateOrder(context, orderId, new Date())
  const result = toResult(orderId, 'dry_run', evaluated.evaluation, null)
  await createAuditLog(prisma, {
    organizationId: context.user.organization.id,
    actorUserId: context.user.id,
    action: 'dispatch.guarded.previewed',
    entityType: 'order',
    entityId: orderId,
    requestId,
    details: {
      eligible: evaluated.evaluation.eligible,
      reason: evaluated.evaluation.reason,
      nearestEligibleDriverId: evaluated.evaluation.policies.nearestEligible.candidates[0]?.driverId ?? null,
      workloadAwareDriverId: evaluated.evaluation.policies.workloadAware.candidates[0]?.driverId ?? null,
    },
  })
  return result
}

export async function runGuardedAssignment(context: AuthenticationContext, orderId: string, dryRun: boolean, requestId: string, requireAutomaticPolicy = true) {
  if (dryRun) return previewGuardedAssignment(context, orderId, requestId)
  const organizationId = context.user.organization.id
  const executionMode: DispatchExecutionMode = requireAutomaticPolicy ? 'auto' : 'manual'
  try {
    const committed = await prisma.$transaction(async (transaction) => {
      const current = await transaction.order.findFirst({ where: { id: orderId, organizationId }, select: { id: true, referenceCode: true, status: true, priority: true, pickupLatitude: true, pickupLongitude: true, promisedDeliveryAt: true, estimatedDeliveryMinutes: true, version: true, assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } }, select: { id: true } } } })
      if (!current) throw new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })
      if (current.status !== OrderStatus.UNASSIGNED || current.assignments.length > 0) throw new AppError({ code: 'DISPATCH_ORDER_NOT_ELIGIBLE', message: 'Only an unassigned order without an active assignment can be auto-assigned.', statusCode: 409 })
      const policy = await transaction.automationPolicy.findUnique({ where: { organizationId_workflow: { organizationId, workflow: AutomationWorkflowKey.SAFE_AUTOMATIC_ORDER_ASSIGNMENT } } })
      if (requireAutomaticPolicy && (!policy || policy.mode !== AutomationMode.AUTO || policy.isPaused)) throw new AppError({ code: 'DISPATCH_AUTO_DISABLED', message: 'Guarded automatic assignment is not enabled.', statusCode: 409 })
      const drivers = await transaction.driver.findMany({ where: { organizationId, isActive: true }, select: { id: true, name: true, userId: true, status: true, isActive: true, isOnDuty: true, capacity: true, currentLocation: { select: { latitude: true, longitude: true, recordedAt: true } }, assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } }, select: { id: true } } } })
      const evaluation = evaluateGuardedDispatch({
        orderId: current.id, referenceCode: current.referenceCode, priority: current.priority.toLowerCase() as 'normal' | 'high' | 'urgent',
        pickupLatitude: current.pickupLatitude === null ? null : Number(current.pickupLatitude), pickupLongitude: current.pickupLongitude === null ? null : Number(current.pickupLongitude),
        promisedDeliveryAt: current.promisedDeliveryAt, estimatedDeliveryMinutes: current.estimatedDeliveryMinutes,
      }, drivers.map((driver) => ({ driverId: driver.id, name: driver.name, status: driver.status.toLowerCase(), isActive: driver.isActive, isOnDuty: driver.isOnDuty, capacity: driver.capacity, activeOrderCount: driver.assignments.length, locationLatitude: driver.currentLocation ? Number(driver.currentLocation.latitude) : null, locationLongitude: driver.currentLocation ? Number(driver.currentLocation.longitude) : null, locationRecordedAt: driver.currentLocation?.recordedAt ?? null })), {
        maxPickupEtaMinutes: policy?.maxPickupEtaMinutes ?? policyDefaults.maxPickupEtaMinutes,
        maxActiveOrders: policy?.maxActiveOrders ?? policyDefaults.maxActiveOrders,
        locationFreshnessSeconds: policy?.locationFreshnessSeconds ?? policyDefaults.locationFreshnessSeconds,
      }, new Date())
      const approvalRanking = evaluation.policies.workloadAware
      const candidate = approvalRanking.candidates[0]
      if (!evaluation.eligible || !candidate) {
        await createAuditLog(transaction, { organizationId, actorUserId: context.user.id, action: 'dispatch.guarded.escalated', entityType: 'order', entityId: orderId, requestId, details: { reason: evaluation.reason, policyVersion: approvalRanking.policyVersion } })
        return { result: toResult(orderId, executionMode, evaluation, null), notificationTarget: null, committedOrderVersion: null }
      }
      const updatedOrder = await transaction.order.updateMany({ where: { id: orderId, organizationId, status: OrderStatus.UNASSIGNED, version: current.version }, data: { status: OrderStatus.ASSIGNED, version: { increment: 1 } } })
      if (updatedOrder.count !== 1) throw new AppError({ code: 'DISPATCH_CONFLICT', message: 'Order changed during guarded assignment. Refresh and retry.', statusCode: 409 })
      const decision = await transaction.dispatchDecision.create({
        data: {
          organizationId,
          orderId,
          driverId: candidate.driverId,
          actorUserId: context.user.id,
          type: DispatchDecisionType.APPROVAL,
          score: candidate.score,
          pickupEtaMinutes: candidate.pickupEtaMinutes,
          policyVersion: approvalRanking.policyVersion,
          reason: evaluation.reason,
          factors: {
            candidateScore: candidate.score,
            pickupEtaMinutes: candidate.pickupEtaMinutes,
            activeOrderCount: candidate.activeOrderCount,
            capacity: candidate.capacity,
            distanceKm: candidate.distanceKm,
            locationAgeSeconds: candidate.locationAgeSeconds,
            reasons: candidate.reasons,
            nearestEligibleDriverId: evaluation.policies.nearestEligible.candidates[0]?.driverId ?? null,
            policyVersions: {
              nearestEligible: evaluation.policies.nearestEligible.policyVersion,
              workloadAware: evaluation.policies.workloadAware.policyVersion,
            },
            mode: executionMode,
          },
        },
      })
      const assignment = await transaction.assignment.create({ data: { organizationId, orderId, driverId: candidate.driverId, dispatchDecisionId: decision.id, status: AssignmentStatus.APPROVED, pickupEtaMinutes: candidate.pickupEtaMinutes } })
      await transaction.deliveryEvent.create({ data: { organizationId, orderId, assignmentId: assignment.id, type: DeliveryEventType.DRIVER_ASSIGNED, toStatus: OrderStatus.ASSIGNED, occurredAt: new Date(), metadata: { policyVersion: approvalRanking.policyVersion, reason: evaluation.reason, mode: executionMode } } })
      await createAuditLog(transaction, {
        organizationId,
        actorUserId: context.user.id,
        action: 'dispatch.guarded.assigned',
        entityType: 'assignment',
        entityId: assignment.id,
        requestId,
        details: {
          orderId,
          driverId: candidate.driverId,
          pickupEtaMinutes: candidate.pickupEtaMinutes,
          policyVersion: approvalRanking.policyVersion,
          nearestEligibleDriverId: evaluation.policies.nearestEligible.candidates[0]?.driverId ?? null,
          mode: executionMode,
        },
      })
      const assignedDriver = drivers.find((driver) => driver.id === candidate.driverId)
      return {
        result: toResult(orderId, executionMode, evaluation, { id: assignment.id, driverId: candidate.driverId, driverName: candidate.driverName, pickupEtaMinutes: candidate.pickupEtaMinutes }),
        notificationTarget: assignedDriver?.userId ? { userId: assignedDriver.userId, referenceCode: current.referenceCode } : null,
        committedOrderVersion: current.version + 1,
      }
    }, { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 })
    if (committed.result.assigned && committed.notificationTarget && committed.committedOrderVersion !== null) {
      await createAndPublishNotification({
        dedupeKey: `order-assigned:${orderId}:${committed.committedOrderVersion}`,
        message: `Order ${committed.notificationTarget.referenceCode} has been assigned to you.`,
        organizationId,
        recipientUserId: committed.notificationTarget.userId,
        resourceId: orderId,
        resourceType: 'order',
        title: 'New order assigned',
        type: NotificationType.ORDER_ASSIGNED,
      })
      broadcastOrderStatus(organizationId, { orderId, status: OrderStatus.ASSIGNED.toLowerCase(), version: committed.committedOrderVersion })
    }
    return committed.result
  } catch (error) {
    if (hasPrismaErrorCode(error, 'P2002') || hasPrismaErrorCode(error, 'P2028') || hasPrismaErrorCode(error, 'P2034')) throw new AppError({ code: 'DISPATCH_CONFLICT', message: 'Another dispatch operation won the assignment race. Refresh and retry.', statusCode: 409 })
    throw error
  }
}
