import type { DatabaseClient } from '../database/prisma.js'
import { IncidentStatus, RecoveryDecisionStatus } from '../generated/prisma/enums.js'
import type { Prisma } from '../generated/prisma/client.js'

const incidentInclude = {
  driver: { select: { id: true, referenceCode: true, name: true } },
  order: { select: { id: true, referenceCode: true, status: true } },
  recommendations: { orderBy: { createdAt: 'desc' as const } },
} satisfies Prisma.OperationalIncidentInclude

export function listIncidents(database: DatabaseClient, organizationId: string, status?: IncidentStatus) {
  return database.operationalIncident.findMany({
    where: { organizationId, ...(status ? { status } : {}) },
    include: incidentInclude,
    orderBy: [{ severity: 'desc' }, { lastSeenAt: 'desc' }],
    take: 100,
  })
}

export function findOpenIncident(database: DatabaseClient, organizationId: string, fingerprint: string) {
  return database.operationalIncident.findFirst({ where: { organizationId, fingerprint, status: { in: [IncidentStatus.OPEN, IncidentStatus.ACKNOWLEDGED] } }, include: incidentInclude })
}

export function createIncident(database: DatabaseClient, data: Prisma.OperationalIncidentUncheckedCreateInput) {
  return database.operationalIncident.create({ data, include: incidentInclude })
}

export function refreshIncident(database: DatabaseClient, id: string, data: Prisma.OperationalIncidentUpdateInput) {
  return database.operationalIncident.update({ where: { id }, data, include: incidentInclude })
}

export function createRecommendation(database: DatabaseClient, data: Prisma.RecoveryRecommendationUncheckedCreateInput) {
  return database.recoveryRecommendation.create({ data })
}

export function findRecommendation(database: DatabaseClient, organizationId: string, incidentId: string, recommendationId: string) {
  return database.recoveryRecommendation.findFirst({ where: { id: recommendationId, incidentId, organizationId }, include: { incident: true } })
}

export function decideRecommendation(database: DatabaseClient, organizationId: string, recommendationId: string, status: RecoveryDecisionStatus, decidedByUserId: string) {
  return database.recoveryRecommendation.updateMany({
    where: { id: recommendationId, organizationId, status: RecoveryDecisionStatus.PROPOSED },
    data: { status, decidedByUserId, decidedAt: new Date() },
  })
}
