import { prisma } from '../database/prisma.js'
import { OrderStatus } from '../generated/prisma/enums.js'
import { toCsv } from '../utils/csv.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { ReportQuery } from '../validators/report.validators.js'

const rangeWhere = (context: AuthenticationContext, query: ReportQuery) => ({
  organizationId: context.user.organization.id,
  ...(query.from || query.to ? { requestedAt: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } } : {}),
})

export async function getOperationalReport(context: AuthenticationContext, query: ReportQuery) {
  const where = rangeWhere(context, query)
  const orders = await prisma.order.findMany({ where, select: { id: true, referenceCode: true, status: true, estimatedDeliveryMinutes: true, requestedAt: true, deliveredAt: true, promisedDeliveryAt: true, deliveryExceptions: { select: { createdAt: true } }, assignments: { where: { status: { in: ['APPROVED', 'ACTIVE', 'COMPLETED'] } }, select: { driver: { select: { id: true, name: true, referenceCode: true } }, acceptedAt: true, completedAt: true } } } })
  const completed = orders.filter((order) => order.status === OrderStatus.DELIVERED)
  const failed = orders.filter((order) => order.status === OrderStatus.FAILED)
  const onTime = completed.filter((order) => order.promisedDeliveryAt && order.deliveredAt && order.deliveredAt <= order.promisedDeliveryAt)
  const durationValues = completed.filter((order) => order.deliveredAt).map((order) => (order.deliveredAt!.getTime() - order.requestedAt.getTime()) / 60_000)
  const driverMap = new Map<string, { driverId: string; name: string; referenceCode: string; assigned: number; completed: number; failed: number; durationTotal: number }>()
  for (const order of orders) for (const assignment of order.assignments) {
    const current = driverMap.get(assignment.driver.id) ?? { driverId: assignment.driver.id, name: assignment.driver.name, referenceCode: assignment.driver.referenceCode, assigned: 0, completed: 0, failed: 0, durationTotal: 0 }
    current.assigned += 1
    if (order.status === OrderStatus.DELIVERED) { current.completed += 1; if (order.deliveredAt) current.durationTotal += (order.deliveredAt.getTime() - order.requestedAt.getTime()) / 60_000 }
    if (order.status === OrderStatus.FAILED) current.failed += 1
    driverMap.set(assignment.driver.id, current)
  }
  return {
    window: { from: query.from?.toISOString() ?? null, to: query.to?.toISOString() ?? null },
    summary: { totalOrders: orders.length, completedDeliveries: completed.length, failedDeliveries: failed.length, averageDeliveryDurationMinutes: durationValues.length ? Number((durationValues.reduce((sum, value) => sum + value, 0) / durationValues.length).toFixed(1)) : null, onTimeDeliveryPercentage: completed.length ? Number(((onTime.length / completed.length) * 100).toFixed(1)) : null, exceptionCount: orders.reduce((sum, order) => sum + order.deliveryExceptions.length, 0) },
    driverPerformance: [...driverMap.values()].map((driver) => ({ ...driver, averageDeliveryDurationMinutes: driver.completed ? Number((driver.durationTotal / driver.completed).toFixed(1)) : null })),
  }
}

export async function exportOperationalReport(context: AuthenticationContext, query: ReportQuery) {
  const where = rangeWhere(context, query)
  const orders = await prisma.order.findMany({ where, orderBy: { requestedAt: 'desc' }, take: 10_000, select: { referenceCode: true, customerName: true, status: true, priority: true, requestedAt: true, promisedDeliveryAt: true, deliveredAt: true, deliveryExceptions: { select: { reason: true } }, assignments: { where: { status: { in: ['APPROVED', 'ACTIVE', 'COMPLETED'] } }, select: { driver: { select: { referenceCode: true, name: true } } } } } })
  return toCsv(['reference_code', 'customer_name', 'status', 'priority', 'requested_at', 'promised_delivery_at', 'delivered_at', 'driver_reference', 'driver_name', 'exception_count'], orders.map((order) => [order.referenceCode, order.customerName, order.status.toLowerCase(), order.priority.toLowerCase(), order.requestedAt.toISOString(), order.promisedDeliveryAt?.toISOString() ?? null, order.deliveredAt?.toISOString() ?? null, order.assignments[0]?.driver.referenceCode ?? null, order.assignments[0]?.driver.name ?? null, order.deliveryExceptions.length]))
}
