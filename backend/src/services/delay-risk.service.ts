import { prisma } from '../database/prisma.js'
import { AssignmentStatus, OrderStatus, UserRole } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { acknowledgePrediction, listPredictions, upsertPrediction } from '../repositories/delay-risk.repository.js'
import { notifyOrganizationRoles, NotificationType } from './notification.service.js'
import { AppError } from '../errors/app-error.js'
import type { AuthenticationContext } from '../types/auth.js'
import { predictDelayRisk } from './delay-risk-engine.js'
import { haversineDistanceKm, predictEtaWithFallback } from './ml-eta-client.js'

const cooldownMs = 30 * 60_000

const toDto = (prediction: Awaited<ReturnType<typeof listPredictions>>[number]) => ({
  id: prediction.id,
  orderId: prediction.orderId,
  referenceCode: prediction.order.referenceCode,
  orderStatus: prediction.order.status.toLowerCase(),
  riskLevel: prediction.riskLevel,
  method: prediction.method,
  modelVersion: prediction.modelVersion,
  predictionAt: prediction.predictionAt.toISOString(),
  deadlineAt: prediction.deadlineAt?.toISOString() ?? null,
  forecastDeliveryAt: prediction.forecastDeliveryAt?.toISOString() ?? null,
  explanation: prediction.explanation,
  suggestedAction: prediction.suggestedAction,
  acknowledgedAt: prediction.acknowledgedAt?.toISOString() ?? null,
})

export async function listDelayRisks(context: AuthenticationContext) {
  return (await listPredictions(prisma, context.user.organization.id)).map(toDto)
}

export async function scanDelayRisks(context: AuthenticationContext, requestId: string) {
  const organizationId = context.user.organization.id
  const now = new Date()
  const orders = await prisma.order.findMany({
    where: { organizationId, status: { in: [OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT] } },
    select: {
      id: true,
      referenceCode: true,
      status: true,
      priority: true,
      pickupLatitude: true,
      pickupLongitude: true,
      dropoffLatitude: true,
      dropoffLongitude: true,
      promisedDeliveryAt: true,
      estimatedDeliveryMinutes: true,
      assignments: {
        where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } },
        take: 1,
        select: {
          driver: {
            select: {
              vehicleType: true,
              _count: { select: { assignments: { where: { status: { in: [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE] } } } } },
            },
          },
        },
      },
    },
  })
  const previous = new Map((await listPredictions(prisma, organizationId)).map((prediction) => [prediction.orderId, prediction]))
  for (const order of orders) {
    const activeDriver = order.assignments[0]?.driver
    const hasCoords = order.pickupLatitude !== null && order.pickupLongitude !== null && order.dropoffLatitude !== null && order.dropoffLongitude !== null
    const distanceKm = hasCoords
      ? haversineDistanceKm(Number(order.pickupLatitude), Number(order.pickupLongitude), Number(order.dropoffLatitude), Number(order.dropoffLongitude))
      : 0
    const etaPrediction = await predictEtaWithFallback({
      distanceKm,
      driverActiveOrders: activeDriver?._count.assignments ?? 1,
      orderPriority: order.priority,
      hourOfDay: now.getUTCHours(),
      isWeekend: now.getUTCDay() === 0 || now.getUTCDay() === 6,
      vehicleType: activeDriver?.vehicleType ?? 'motorcycle',
      fallbackMinutes: order.estimatedDeliveryMinutes,
    })
    const result = predictDelayRisk({
      orderId: order.id,
      referenceCode: order.referenceCode,
      status: order.status,
      deadlineAt: order.promisedDeliveryAt,
      estimatedDeliveryMinutes: etaPrediction.estimatedDeliveryMinutes,
      now,
      method: etaPrediction.method,
    })
    const prior = previous.get(order.id)
    const shouldAlert = (result.riskLevel === 'high' || result.riskLevel === 'medium')
      && (!prior?.lastAlertedAt || now.getTime() - prior.lastAlertedAt.getTime() >= cooldownMs)
    const prediction = await upsertPrediction(prisma, organizationId, order.id, {
      organizationId,
      orderId: order.id,
      riskLevel: result.riskLevel,
      method: result.method,
      modelVersion: etaPrediction.modelVersion,
      predictionAt: now,
      deadlineAt: result.deadlineAt,
      forecastDeliveryAt: result.forecastDeliveryAt,
      explanation: result.explanation,
      suggestedAction: result.suggestedAction,
      ...(shouldAlert ? { lastAlertedAt: now } : {}),
    })
    if (shouldAlert) {
      await notifyOrganizationRoles({
        organizationId,
        type: NotificationType.DELIVERY_DELAY,
        title: `Delivery at risk: ${order.referenceCode}`,
        message: `${result.explanation} ${result.suggestedAction}`,
        dedupeKey: `delay-risk:${order.id}:${result.riskLevel}:${Math.floor(now.getTime() / cooldownMs)}`,
        resourceType: 'order',
        resourceId: order.id,
      }, [UserRole.ADMIN, UserRole.DISPATCHER])
    }
    await createAuditLog(prisma, {
      organizationId,
      actorUserId: context.user.id,
      action: 'delay-risk.predicted',
      entityType: 'delay_risk_prediction',
      entityId: prediction.id,
      requestId,
      details: { orderId: order.id, riskLevel: result.riskLevel, method: result.method, alerted: shouldAlert },
    })
  }
  return listDelayRisks(context)
}

export async function acknowledgeDelayRisk(context: AuthenticationContext, predictionId: string, requestId: string) {
  const result = await acknowledgePrediction(prisma, context.user.organization.id, predictionId, context.user.id)
  if (result.count !== 1) throw new AppError({ code: 'DELAY_RISK_NOT_FOUND', message: 'Delay-risk prediction was not found.', statusCode: 404 })
  await createAuditLog(prisma, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'delay-risk.acknowledged', entityType: 'delay_risk_prediction', entityId: predictionId, requestId, details: {} })
  return listDelayRisks(context)
}
