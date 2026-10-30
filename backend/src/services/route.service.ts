import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { OrderStatus, RoutePlanStatus } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { approveRoutePlan, createRoutePlan, findDriverRouteSnapshot, findRoutePlan } from '../repositories/route.repository.js'
import { optimizeRoute, RouteOptimizationError, type RouteOrderInput } from './route-optimizer.js'
import type { AuthenticationContext } from '../types/auth.js'

const routeOptimizerVersion = 'greedy-deadline-v1'
const routeSource = 'geographic-baseline-fallback'

function routeError(error: RouteOptimizationError): AppError {
  return new AppError({
    code: `ROUTE_${error.code}`,
    message: error.message,
    statusCode: 422,
    details: { routingSource: routeSource, roadNetworkAvailable: false },
  })
}

function routePlanDto(plan: NonNullable<Awaited<ReturnType<typeof findRoutePlan>>>) {
  return {
    id: plan.id,
    driver: plan.driver,
    status: plan.status.toLowerCase(),
    version: plan.version,
    routingSource: plan.routingSource,
    roadNetworkAvailable: false,
    optimizerVersion: plan.optimizerVersion,
    totalDistanceKm: Number(plan.totalDistanceKm),
    totalDurationMinutes: plan.totalDurationMinutes,
    computationTimeMs: plan.computationTimeMs,
    deadlineViolationCount: plan.deadlineViolationCount,
    createdAt: plan.createdAt.toISOString(),
    approvedAt: plan.approvedAt?.toISOString() ?? null,
    stops: plan.stops.map((stop) => ({
      sequence: stop.sequence,
      orderId: stop.orderId,
      assignmentId: stop.assignmentId,
      kind: stop.kind,
      label: stop.label,
      latitude: Number(stop.latitude),
      longitude: Number(stop.longitude),
      etaMinutes: stop.etaMinutes,
      deadlineAt: stop.deadlineAt?.toISOString() ?? null,
    })),
  }
}

export async function generateRouteRecommendation(context: AuthenticationContext, driverId: string, requestId: string) {
  const startedAt = performance.now()
  const driver = await findDriverRouteSnapshot(prisma, context.user.organization.id, driverId)
  if (!driver) throw new AppError({ code: 'DRIVER_NOT_FOUND', message: 'Driver was not found.', statusCode: 404 })
  if (!driver.currentLocation) throw new AppError({ code: 'ROUTE_ORIGIN_UNAVAILABLE', message: 'A current driver location is required before generating a route.', statusCode: 422 })

  const orders: RouteOrderInput[] = driver.assignments.map((assignment) => ({
    assignmentId: assignment.id,
    dropoff: assignment.order.dropoffLatitude === null || assignment.order.dropoffLongitude === null ? null : { latitude: Number(assignment.order.dropoffLatitude), longitude: Number(assignment.order.dropoffLongitude) },
    dropoffLabel: assignment.order.dropoffLabel,
    orderId: assignment.order.id,
    pickup: assignment.order.pickupLatitude === null || assignment.order.pickupLongitude === null ? null : { latitude: Number(assignment.order.pickupLatitude), longitude: Number(assignment.order.pickupLongitude) },
    pickupLabel: assignment.order.pickupLabel,
    promisedDeliveryAt: assignment.order.promisedDeliveryAt,
    referenceCode: assignment.order.referenceCode,
    status: assignment.order.status === OrderStatus.IN_TRANSIT ? 'in_transit' : 'assigned',
  }))

  let optimized
  try {
    optimized = optimizeRoute({
      latitude: Number(driver.currentLocation.latitude),
      longitude: Number(driver.currentLocation.longitude),
      label: driver.currentLocation.label ?? 'Current driver location',
    }, orders, driver.capacity)
  } catch (error) {
    if (error instanceof RouteOptimizationError) throw routeError(error)
    throw error
  }

  const computationTimeMs = Math.max(0, Math.round(performance.now() - startedAt))
  const plan = await prisma.$transaction(async (transaction) => {
    const created = await createRoutePlan(transaction, {
      organizationId: context.user.organization.id,
      driverId: driver.id,
      routingSource: routeSource,
      optimizerVersion: routeOptimizerVersion,
      totalDistanceKm: optimized.distanceKm,
      totalDurationMinutes: optimized.durationMinutes,
      computationTimeMs,
      deadlineViolationCount: optimized.deadlineViolationCount,
      createdByUserId: context.user.id,
      stops: {
        create: optimized.stops.map((stop) => ({
          orderId: stop.orderId,
          assignmentId: stop.assignmentId,
          sequence: stop.sequence,
          kind: stop.kind,
          label: stop.label,
          latitude: stop.latitude,
          longitude: stop.longitude,
          etaMinutes: stop.etaMinutes,
          deadlineAt: stop.deadlineAt,
        })),
      },
    })
    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'route_plan.recommended',
      entityType: 'route_plan',
      entityId: created.id,
      requestId,
      details: {
        driverId: driver.id,
        routingSource: routeSource,
        optimizerVersion: routeOptimizerVersion,
        totalDistanceKm: optimized.distanceKm,
        totalDurationMinutes: optimized.durationMinutes,
        deadlineViolationCount: optimized.deadlineViolationCount,
      },
    })
    return created
  })
  return routePlanDto(plan)
}

export async function approveRouteRecommendation(context: AuthenticationContext, routePlanId: string, version: number, requestId: string) {
  const plan = await findRoutePlan(prisma, context.user.organization.id, routePlanId)
  if (!plan) throw new AppError({ code: 'ROUTE_PLAN_NOT_FOUND', message: 'Route recommendation was not found.', statusCode: 404 })
  if (plan.status !== RoutePlanStatus.PROPOSED || plan.version !== version) throw new AppError({ code: 'ROUTE_PLAN_CONFLICT', message: 'This route recommendation is no longer current. Generate a fresh recommendation.', statusCode: 409 })

  return prisma.$transaction(async (transaction) => {
    const current = await findDriverRouteSnapshot(transaction, context.user.organization.id, plan.driver.id)
    const currentAssignmentIds = new Set(current?.assignments.map((assignment) => assignment.id))
    if (!current || current.assignments.length !== new Set(plan.stops.map((stop) => stop.assignmentId)).size || plan.stops.some((stop) => !currentAssignmentIds.has(stop.assignmentId))) {
      throw new AppError({ code: 'ROUTE_PLAN_STALE', message: 'Assigned deliveries changed. Refresh the route recommendation before approval.', statusCode: 409 })
    }
    const updated = await approveRoutePlan(transaction, context.user.organization.id, routePlanId, version, context.user.id)
    if (updated.count !== 1) throw new AppError({ code: 'ROUTE_PLAN_CONFLICT', message: 'This route recommendation is no longer current.', statusCode: 409 })
    await createAuditLog(transaction, {
      organizationId: context.user.organization.id,
      actorUserId: context.user.id,
      action: 'route_plan.approved',
      entityType: 'route_plan',
      entityId: routePlanId,
      requestId,
      details: { version },
    })
    const approved = await findRoutePlan(transaction, context.user.organization.id, routePlanId)
    if (!approved) throw new AppError({ code: 'ROUTE_PLAN_NOT_FOUND', message: 'Approved route recommendation was not found.', statusCode: 404 })
    return routePlanDto(approved)
  })
}
