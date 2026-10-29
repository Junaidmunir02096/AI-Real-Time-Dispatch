import type { DatabaseClient } from '../database/prisma.js'
import type { Prisma } from '../generated/prisma/client.js'

interface AuditInput {
  action: string
  actorUserId: string
  details?: Prisma.InputJsonValue
  entityId: string
  entityType: string
  organizationId: string
  requestId: string
}

export function createAuditLog(database: DatabaseClient, input: AuditInput) {
  return database.auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      requestId: input.requestId,
      ...(input.details ? { details: input.details } : {}),
    },
  })
}
