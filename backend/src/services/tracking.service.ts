import { createHash, randomBytes } from 'node:crypto'
import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { OrderStatus, UserRole } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { listDriversByOrganization } from '../repositories/driver.repository.js'
import { createTrackingToken, findTokenByHash, revokeTrackingToken, touchTrackingToken } from '../repositories/tracking.repository.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { TrackingTokenInput } from '../validators/tracking.validators.js'

const staleLocationMilliseconds = 2 * 60 * 1000

export async function getFleetTrackingSnapshot(context: AuthenticationContext) {
  const now = Date.now()
  const drivers = await listDriversByOrganization(context.user.organization.id)
  return {
    generatedAt: new Date(now).toISOString(),
    staleAfterSeconds: staleLocationMilliseconds / 1000,
    drivers: drivers.map((driver) => {
      const location = driver.currentLocation
      const locationStatus = !driver.isOnDuty ? 'offline' : !location || now - location.receivedAt.getTime() > staleLocationMilliseconds ? 'stale' : 'online'
      return {
        id: driver.id, referenceCode: driver.referenceCode, name: driver.name,
        initials: driver.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
        status: driver.status.toLowerCase(), isActive: driver.isActive, isOnDuty: driver.isOnDuty, locationStatus,
        vehicleLabel: driver.vehicleLabel, vehicleType: driver.vehicleType, capacity: driver.capacity,
        rating: Number(driver.rating), activeOrderCount: driver.assignments.length,
        currentOrderId: driver.assignments[0]?.order.referenceCode ?? null,
        currentLocation: location ? {
          latitude: Number(location.latitude), longitude: Number(location.longitude),
          accuracyMeters: location.accuracyMeters === null ? null : Number(location.accuracyMeters),
          label: location.label, recordedAt: location.recordedAt.toISOString(), receivedAt: location.receivedAt.toISOString(),
        } : null,
      }
    }),
  }
}

const invalidTrackingLink = () => new AppError({ code: 'TRACKING_LINK_NOT_FOUND', message: 'This tracking link is invalid or no longer available.', statusCode: 404 })
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

function publicStatus(status: OrderStatus) {
  const value = status.toLowerCase()
  return value === 'in_transit' ? 'out_for_delivery' : value
}

export async function getPublicTracking(token: string) {
  const record = await findTokenByHash(prisma, hashToken(token))
  if (!record || record.revokedAt || record.expiresAt <= new Date()) throw invalidTrackingLink()
  await touchTrackingToken(prisma, record.id)
  const status = publicStatus(record.order.status)
  const etaAvailable = status !== 'delivered' && status !== 'cancelled' && status !== 'failed' && record.order.promisedDeliveryAt !== null
  return {
    organizationName: record.organization.name, referenceCode: record.order.referenceCode, status,
    statusLabel: status === 'out_for_delivery' ? 'Out for delivery' : status === 'unassigned' ? 'Order received' : status === 'assigned' ? 'Delivery scheduled' : status === 'delivered' ? 'Delivered' : status === 'failed' ? 'Delivery exception' : 'Cancelled',
    eta: etaAvailable ? { available: true, promisedDeliveryAt: record.order.promisedDeliveryAt?.toISOString() ?? null, label: 'Estimated delivery by' } : {
      available: false, promisedDeliveryAt: null,
      label: status === 'failed' ? 'Delivery time will be updated after the exception is resolved.' : status === 'cancelled' ? 'This order was cancelled.' : 'An estimated delivery time is not available yet.',
    },
    lastUpdatedAt: record.order.updatedAt.toISOString(), deliveredAt: record.order.deliveredAt?.toISOString() ?? null,
    timeline: record.order.deliveryEvents.map((event) => ({
      type: event.type === 'ORDER_CREATED' ? 'order_received' : event.type === 'DRIVER_ASSIGNED' ? 'delivery_scheduled' : event.type === 'IN_TRANSIT' ? 'out_for_delivery' : event.type === 'DELIVERED' ? 'delivered' : event.type === 'DELIVERY_FAILED' ? 'delivery_exception' : event.type === 'DELIVERY_RETRY_SCHEDULED' ? 'retry_scheduled' : event.type === 'CANCELLED' ? 'cancelled' : 'status_updated',
      occurredAt: event.occurredAt.toISOString(), isCurrent: event.toStatus === record.order.status,
    })),
  }
}

export async function issueTrackingToken(context: AuthenticationContext, orderId: string, input: TrackingTokenInput, requestId: string) {
  if (context.user.role !== UserRole.ADMIN && context.user.role !== UserRole.DISPATCHER) throw new AppError({ code: 'AUTHORIZATION_DENIED', message: 'You do not have permission to issue tracking links.', statusCode: 403 })
  const order = await prisma.order.findFirst({ where: { id: orderId, organizationId: context.user.organization.id }, select: { id: true, referenceCode: true } })
  if (!order) throw new AppError({ code: 'ORDER_NOT_FOUND', message: 'Order was not found.', statusCode: 404 })
  const rawToken = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + input.expiresInDays * 86_400_000)
  return prisma.$transaction(async (transaction) => {
    await revokeTrackingToken(transaction, context.user.organization.id, orderId)
    const token = await createTrackingToken(transaction, { organizationId: context.user.organization.id, orderId, tokenHash: hashToken(rawToken), expiresAt })
    await createAuditLog(transaction, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'tracking_token.issued', entityType: 'order', entityId: orderId, requestId, details: { tokenId: token.id, expiresAt: expiresAt.toISOString() } })
    return { orderId, referenceCode: order.referenceCode, token: rawToken, expiresAt: expiresAt.toISOString() }
  })
}

export async function revokeTrackingLink(context: AuthenticationContext, orderId: string, requestId: string) {
  if (context.user.role !== UserRole.ADMIN && context.user.role !== UserRole.DISPATCHER) throw new AppError({ code: 'AUTHORIZATION_DENIED', message: 'You do not have permission to revoke tracking links.', statusCode: 403 })
  const result = await revokeTrackingToken(prisma, context.user.organization.id, orderId)
  if (result.count === 0) throw invalidTrackingLink()
  await createAuditLog(prisma, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'tracking_token.revoked', entityType: 'order', entityId: orderId, requestId })
  return { orderId, revoked: true }
}
