import type { DatabaseClient } from '../database/prisma.js'
import type { Prisma } from '../generated/prisma/client.js'

const predictionInclude = { order: { select: { id: true, referenceCode: true, status: true } } } satisfies Prisma.DelayRiskPredictionInclude

export function listPredictions(database: DatabaseClient, organizationId: string) {
  return database.delayRiskPrediction.findMany({ where: { organizationId }, include: predictionInclude, orderBy: [{ riskLevel: 'desc' }, { predictionAt: 'desc' }], take: 100 })
}

export function upsertPrediction(database: DatabaseClient, organizationId: string, orderId: string, data: Prisma.DelayRiskPredictionUncheckedCreateInput) {
  return database.delayRiskPrediction.findFirst({ where: { organizationId, orderId } }).then((existing) => existing
    ? database.delayRiskPrediction.update({
      where: { id: existing.id },
      data: {
      riskLevel: data.riskLevel,
      method: data.method,
      modelVersion: data.modelVersion,
      predictionAt: data.predictionAt,
      deadlineAt: data.deadlineAt ?? null,
      forecastDeliveryAt: data.forecastDeliveryAt ?? null,
      explanation: data.explanation,
      suggestedAction: data.suggestedAction,
      ...(data.lastAlertedAt === undefined ? {} : { lastAlertedAt: data.lastAlertedAt }),
      },
      include: predictionInclude,
    })
    : database.delayRiskPrediction.create({ data, include: predictionInclude }))
}

export function acknowledgePrediction(database: DatabaseClient, organizationId: string, predictionId: string, userId: string) {
  return database.delayRiskPrediction.updateMany({ where: { id: predictionId, organizationId }, data: { acknowledgedAt: new Date(), acknowledgedByUserId: userId } })
}
