import type { DatabaseClient } from '../database/prisma.js'

export function findTokenByHash(database: DatabaseClient, tokenHash: string) {
  return database.trackingToken.findUnique({
    where: { tokenHash },
    include: {
      organization: { select: { name: true } },
      order: {
        include: {
          deliveryEvents: { orderBy: { occurredAt: 'asc' } },
        },
      },
    },
  })
}

export function findOrderToken(database: DatabaseClient, organizationId: string, orderId: string) {
  return database.trackingToken.findFirst({ where: { organizationId, orderId } })
}

export function createTrackingToken(database: DatabaseClient, data: {
  expiresAt: Date
  organizationId: string
  orderId: string
  tokenHash: string
}) {
  return database.trackingToken.create({ data })
}

export function revokeTrackingToken(database: DatabaseClient, organizationId: string, orderId: string) {
  return database.trackingToken.updateMany({
    where: { organizationId, orderId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

export function touchTrackingToken(database: DatabaseClient, id: string) {
  return database.trackingToken.update({ where: { id }, data: { lastAccessedAt: new Date() } })
}
