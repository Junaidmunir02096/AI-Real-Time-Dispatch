import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { IncidentSeverity, IncidentStatus, IncidentType, NotificationType, RecoveryActionType, RecoveryDecisionStatus, OrderStatus, AssignmentStatus, UserRole } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { createIncident, createRecommendation, decideRecommendation, findOpenIncident, findRecommendation, listIncidents, refreshIncident } from '../repositories/incident.repository.js'
import { detectDispatchIncidents, type IncidentDetectionInput } from './incident-engine.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { IncidentScanInput } from '../validators/incident.validators.js'
import { notifyOrganizationRoles } from './notification.service.js'

const incidentTypeMap: Record<string, IncidentType> = {
  stale_gps: IncidentType.STALE_GPS, driver_offline: IncidentType.DRIVER_OFFLINE, deadline_risk: IncidentType.DEADLINE_RISK,
  assignment_rejected: IncidentType.ASSIGNMENT_REJECTED, excessive_workload: IncidentType.EXCESSIVE_WORKLOAD,
  repeated_failures: IncidentType.REPEATED_FAILURES, routing_unavailable: IncidentType.ROUTING_UNAVAILABLE, assignment_conflict: IncidentType.ASSIGNMENT_CONFLICT,
}
const severityMap: Record<string, IncidentSeverity> = { low: IncidentSeverity.LOW, medium: IncidentSeverity.MEDIUM, high: IncidentSeverity.HIGH, critical: IncidentSeverity.CRITICAL }
const actionMap: Record<string, RecoveryActionType> = {
  wait_monitor: RecoveryActionType.WAIT_MONITOR, contact_driver: RecoveryActionType.CONTACT_DRIVER, reassign_unpicked: RecoveryActionType.REASSIGN_UNPICKED,
  prioritize_urgent: RecoveryActionType.PRIORITIZE_URGENT, recalculate_route: RecoveryActionType.RECALCULATE_ROUTE, escalate_dispatcher: RecoveryActionType.ESCALATE_DISPATCHER,
}
const getIncidentType = (type: string) => incidentTypeMap[type] ?? IncidentType.ASSIGNMENT_CONFLICT
const getSeverity = (severity: string) => severityMap[severity] ?? IncidentSeverity.MEDIUM
const getAction = (action: string) => actionMap[action] ?? RecoveryActionType.ESCALATE_DISPATCHER

const orderStatus = (status: OrderStatus): 'assigned' | 'in_transit' | 'failed' | 'cancelled' | 'delivered' => status.toLowerCase() as 'assigned' | 'in_transit' | 'failed' | 'cancelled' | 'delivered'

function toIncidentDto(incident: Awaited<ReturnType<typeof listIncidents>>[number]) {
  return {
    id: incident.id, type: incident.type.toLowerCase(), severity: incident.severity.toLowerCase(), status: incident.status.toLowerCase(),
    title: incident.title, explanation: incident.explanation, impactEstimate: incident.impactEstimate,
    driver: incident.driver, order: incident.order, detectedAt: incident.detectedAt.toISOString(), lastSeenAt: incident.lastSeenAt.toISOString(),
    recommendations: incident.recommendations.map((recommendation) => ({
      id: recommendation.id, action: recommendation.action.toLowerCase(), status: recommendation.status.toLowerCase(),
      reason: recommendation.reason, estimatedImpact: recommendation.estimatedImpact, requiresApproval: recommendation.requiresApproval,
      decidedAt: recommendation.decidedAt?.toISOString() ?? null,
    })),
  }
}

export async function getIncidents(context: AuthenticationContext, status?: string) {
  const mappedStatus = status ? IncidentStatus[status.toUpperCase() as keyof typeof IncidentStatus] : undefined
  return (await listIncidents(prisma, context.user.organization.id, mappedStatus)).map(toIncidentDto)
}

export async function scanIncidents(context: AuthenticationContext, input: IncidentScanInput, requestId: string) {
  const organizationId = context.user.organization.id
  const [drivers, orders, rejected] = await prisma.$transaction([
    prisma.driver.findMany({
      where: { organizationId, isActive: true },
      include: { currentLocation: true, assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } }, include: { order: true } } },
    }),
    prisma.order.findMany({
      where: { organizationId, status: { in: [OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT, OrderStatus.FAILED] } },
      include: { assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } } }, deliveryExceptions: { where: { createdAt: { gte: new Date(Date.now() - 86_400_000) } } } },
    }),
    prisma.assignment.findMany({ where: { organizationId, status: AssignmentStatus.REJECTED, updatedAt: { gte: new Date(Date.now() - 86_400_000) } }, select: { orderId: true } }),
  ])
  const now = new Date()
  const detectionInput: IncidentDetectionInput = {
    now, routingAvailable: input.routingAvailable,
    drivers: drivers.map((driver) => ({ driverId: driver.id, driverName: driver.name, capacity: driver.capacity, isOnDuty: driver.isOnDuty, status: driver.status.toLowerCase() as 'available' | 'on_trip' | 'offline', locationReceivedAt: driver.currentLocation?.receivedAt ?? null, activeOrderIds: driver.assignments.map((assignment) => assignment.orderId) })),
    orders: orders.map((order) => {
      const assignment = order.assignments[0]
      return { assignedDriverId: assignment?.driverId ?? null, deadlineAt: order.promisedDeliveryAt, estimatedDeliveryMinutes: order.estimatedDeliveryMinutes, failureCount24h: order.deliveryExceptions.length, isPickedUp: order.status === OrderStatus.IN_TRANSIT, orderId: order.id, referenceCode: order.referenceCode, status: orderStatus(order.status) }
    }),
    assignmentRejectedOrderIds: rejected.map((assignment) => assignment.orderId),
  }
  const detections = detectDispatchIncidents(detectionInput)
  await prisma.$transaction(async (transaction) => {
    for (const detection of detections) {
      const existing = await findOpenIncident(transaction, organizationId, detection.fingerprint)
      const incident = existing ? await refreshIncident(transaction, existing.id, { lastSeenAt: now, severity: getSeverity(detection.severity) }) : await createIncident(transaction, {
        organizationId, driverId: detection.driverId, orderId: detection.orderId, type: getIncidentType(detection.type), severity: getSeverity(detection.severity),
        fingerprint: detection.fingerprint, title: detection.title, explanation: detection.explanation, impactEstimate: detection.impactEstimate, detectedAt: now, lastSeenAt: now,
      })
      if (!existing) {
        for (const recommendation of detection.recommendations) await createRecommendation(transaction, { incidentId: incident.id, organizationId, action: getAction(recommendation.action), reason: recommendation.reason, estimatedImpact: recommendation.estimatedImpact, requiresApproval: true })
      }
      if (existing) {
        for (const recommendation of detection.recommendations) {
          if (!existing.recommendations.some((current) => current.action === getAction(recommendation.action) && current.status === RecoveryDecisionStatus.PROPOSED)) await createRecommendation(transaction, { incidentId: incident.id, organizationId, action: getAction(recommendation.action), reason: recommendation.reason, estimatedImpact: recommendation.estimatedImpact, requiresApproval: true })
        }
      }
      await createAuditLog(transaction, { organizationId, actorUserId: context.user.id, action: existing ? 'incident.refreshed' : 'incident.detected', entityType: 'operational_incident', entityId: incident.id, requestId, details: { fingerprint: detection.fingerprint, type: detection.type, severity: detection.severity } })
    }
  })
  return (await listIncidents(prisma, organizationId, IncidentStatus.OPEN)).map(toIncidentDto)
}

export async function decideRecovery(context: AuthenticationContext, incidentId: string, recommendationId: string, decision: 'approve' | 'reject', requestId: string) {
  const recommendation = await findRecommendation(prisma, context.user.organization.id, incidentId, recommendationId)
  if (!recommendation) throw new AppError({ code: 'RECOVERY_RECOMMENDATION_NOT_FOUND', message: 'Recovery recommendation was not found.', statusCode: 404 })
  if (recommendation.status !== RecoveryDecisionStatus.PROPOSED) throw new AppError({ code: 'RECOVERY_ALREADY_DECIDED', message: 'This recovery recommendation has already been decided.', statusCode: 409 })
  if (decision === 'approve' && recommendation.action === RecoveryActionType.REASSIGN_UNPICKED) {
    const order = await prisma.order.findFirst({ where: { id: recommendation.incident.orderId ?? '', organizationId: context.user.organization.id }, select: { status: true } })
    if (order?.status === OrderStatus.IN_TRANSIT) throw new AppError({ code: 'PICKED_UP_REASSIGNMENT_FORBIDDEN', message: 'Picked-up deliveries require an explicit handover workflow and cannot be automatically reassigned.', statusCode: 409 })
  }
  const status = decision === 'approve' ? RecoveryDecisionStatus.APPROVED : RecoveryDecisionStatus.REJECTED
  const result = await prisma.$transaction(async (transaction) => {
    const updated = await decideRecommendation(transaction, context.user.organization.id, recommendationId, status, context.user.id)
    if (updated.count !== 1) throw new AppError({ code: 'RECOVERY_DECISION_CONFLICT', message: 'This recovery recommendation is no longer current.', statusCode: 409 })
    if (decision === 'approve') await transaction.operationalIncident.update({ where: { id: incidentId }, data: { status: IncidentStatus.ACKNOWLEDGED } })
    await createAuditLog(transaction, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: `recovery.${decision}`, entityType: 'recovery_recommendation', entityId: recommendationId, requestId, details: { action: recommendation.action.toLowerCase(), incidentId } })
    const refreshed = await listIncidents(transaction, context.user.organization.id)
    const incident = refreshed.find((candidate) => candidate.id === incidentId)
    if (!incident) throw new AppError({ code: 'INCIDENT_NOT_FOUND', message: 'Incident was not found.', statusCode: 404 })
    return toIncidentDto(incident)
  })
  if (decision === 'approve' && recommendation.action === RecoveryActionType.ESCALATE_DISPATCHER) {
    await notifyOrganizationRoles({
      organizationId: context.user.organization.id,
      type: NotificationType.INCIDENT_ESCALATED,
      title: 'Incident escalated',
      message: `Incident ${incidentId} was escalated for dispatcher review.`,
      dedupeKey: `incident-escalated:${incidentId}`,
      resourceType: 'incident',
      resourceId: incidentId,
    }, [UserRole.ADMIN, UserRole.DISPATCHER])
  }
  return result
}
