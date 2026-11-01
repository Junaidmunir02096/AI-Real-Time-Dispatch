import { prisma } from '../database/prisma.js'
import { AssignmentStatus, DispatchDecisionType, OrderStatus } from '../generated/prisma/enums.js'
import type { AuthenticationContext } from '../types/auth.js'
import { toCsv } from '../utils/csv.js'
import type { ReportQuery } from '../validators/report.validators.js'

const activeAssignmentStatuses = [AssignmentStatus.APPROVED, AssignmentStatus.ACTIVE, AssignmentStatus.COMPLETED, AssignmentStatus.CANCELLED, AssignmentStatus.REJECTED]

const rangeWhere = (context: AuthenticationContext, query: ReportQuery) => ({
  organizationId: context.user.organization.id,
  ...(query.from || query.to ? { requestedAt: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } } : {}),
})

const decisionRangeWhere = (context: AuthenticationContext, query: ReportQuery) => ({
  organizationId: context.user.organization.id,
  ...(query.from || query.to ? { createdAt: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } } : {}),
})

const round = (value: number) => Number(value.toFixed(1))
const minutesBetween = (start: Date, end: Date) => (end.getTime() - start.getTime()) / 60_000
const startOfUtcWeek = (value: Date) => {
  const date = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()))
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() - day + 1)
  return date
}
const periodKey = (value: Date, period: ReportQuery['period']) => (period === 'weekly' ? startOfUtcWeek(value) : new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()))).toISOString().slice(0, 10)

export async function getOperationalReport(context: AuthenticationContext, query: ReportQuery) {
  const [orders, decisions] = await Promise.all([
    prisma.order.findMany({
      where: rangeWhere(context, query),
      orderBy: { requestedAt: 'asc' },
      take: 10_000,
      select: {
        id: true,
        referenceCode: true,
        status: true,
        estimatedDeliveryMinutes: true,
        requestedAt: true,
        deliveredAt: true,
        promisedDeliveryAt: true,
        deliveryExceptions: { select: { reason: true, createdAt: true } },
        assignments: {
          where: { status: { in: activeAssignmentStatuses } },
          select: {
            status: true,
            pickupEtaMinutes: true,
            driver: { select: { id: true, name: true, referenceCode: true } },
          },
        },
      },
    }),
    prisma.dispatchDecision.findMany({ where: decisionRangeWhere(context, query), select: { type: true } }),
  ])

  const completed = orders.filter((order) => order.status === OrderStatus.DELIVERED && order.deliveredAt)
  const failed = orders.filter((order) => order.status === OrderStatus.FAILED)
  const evaluatedOnTime = completed.filter((order) => order.promisedDeliveryAt)
  const onTime = evaluatedOnTime.filter((order) => order.deliveredAt! <= order.promisedDeliveryAt!)
  const durationValues = completed.map((order) => minutesBetween(order.requestedAt, order.deliveredAt!))
  const delayed = evaluatedOnTime.filter((order) => order.deliveredAt! > order.promisedDeliveryAt!)
  const delayMinutes = delayed.map((order) => minutesBetween(order.promisedDeliveryAt!, order.deliveredAt!))

  const driverMap = new Map<string, { driverId: string; name: string; referenceCode: string; assigned: number; completed: number; failed: number; rejected: number; durationTotal: number }>()
  for (const order of orders) {
    for (const assignment of order.assignments) {
      const current = driverMap.get(assignment.driver.id) ?? { driverId: assignment.driver.id, name: assignment.driver.name, referenceCode: assignment.driver.referenceCode, assigned: 0, completed: 0, failed: 0, rejected: 0, durationTotal: 0 }
      current.assigned += 1
      if (assignment.status === AssignmentStatus.REJECTED) current.rejected += 1
      if (order.status === OrderStatus.DELIVERED && order.deliveredAt) {
        current.completed += 1
        current.durationTotal += minutesBetween(order.requestedAt, order.deliveredAt)
      }
      if (order.status === OrderStatus.FAILED) current.failed += 1
      driverMap.set(assignment.driver.id, current)
    }
  }

  const periodMap = new Map<string, { periodStart: string; totalOrders: number; completedDeliveries: number; failedDeliveries: number; onTime: number; evaluatedOnTime: number; durationTotal: number }>()
  for (const order of orders) {
    const key = periodKey(order.requestedAt, query.period)
    const current = periodMap.get(key) ?? { periodStart: key, totalOrders: 0, completedDeliveries: 0, failedDeliveries: 0, onTime: 0, evaluatedOnTime: 0, durationTotal: 0 }
    current.totalOrders += 1
    if (order.status === OrderStatus.DELIVERED && order.deliveredAt) {
      current.completedDeliveries += 1
      current.durationTotal += minutesBetween(order.requestedAt, order.deliveredAt)
      if (order.promisedDeliveryAt) {
        current.evaluatedOnTime += 1
        if (order.deliveredAt <= order.promisedDeliveryAt) current.onTime += 1
      }
    }
    if (order.status === OrderStatus.FAILED) current.failedDeliveries += 1
    periodMap.set(key, current)
  }

  const exceptionReasons = new Map<string, number>()
  for (const order of orders) for (const exception of order.deliveryExceptions) exceptionReasons.set(exception.reason.toLowerCase(), (exceptionReasons.get(exception.reason.toLowerCase()) ?? 0) + 1)
  const assignments = orders.flatMap((order) => order.assignments)
  const pickupEtas = assignments.flatMap((assignment) => assignment.pickupEtaMinutes === null ? [] : [assignment.pickupEtaMinutes])
  const decisionCount = (type: DispatchDecisionType) => decisions.filter((decision) => decision.type === type).length

  return {
    window: { from: query.from?.toISOString() ?? null, to: query.to?.toISOString() ?? null, period: query.period },
    summary: {
      totalOrders: orders.length,
      completedDeliveries: completed.length,
      failedDeliveries: failed.length,
      averageDeliveryDurationMinutes: durationValues.length ? round(durationValues.reduce((sum, value) => sum + value, 0) / durationValues.length) : null,
      onTimeDeliveryPercentage: evaluatedOnTime.length ? round((onTime.length / evaluatedOnTime.length) * 100) : null,
      onTimeEvaluatedDeliveries: evaluatedOnTime.length,
      exceptionCount: orders.reduce((sum, order) => sum + order.deliveryExceptions.length, 0),
    },
    periodPerformance: [...periodMap.values()].map((period) => ({
      periodStart: period.periodStart,
      totalOrders: period.totalOrders,
      completedDeliveries: period.completedDeliveries,
      failedDeliveries: period.failedDeliveries,
      averageDeliveryDurationMinutes: period.completedDeliveries ? round(period.durationTotal / period.completedDeliveries) : null,
      onTimeDeliveryPercentage: period.evaluatedOnTime ? round((period.onTime / period.evaluatedOnTime) * 100) : null,
    })),
    driverPerformance: [...driverMap.values()].map((driver) => ({
      driverId: driver.driverId,
      name: driver.name,
      referenceCode: driver.referenceCode,
      assigned: driver.assigned,
      completed: driver.completed,
      failed: driver.failed,
      rejected: driver.rejected,
      completionRate: driver.assigned ? round((driver.completed / driver.assigned) * 100) : null,
      averageDeliveryDurationMinutes: driver.completed ? round(driver.durationTotal / driver.completed) : null,
    })),
    dispatchStatistics: {
      recommendations: decisionCount(DispatchDecisionType.RECOMMENDATION),
      approvals: decisionCount(DispatchDecisionType.APPROVAL),
      rejections: decisionCount(DispatchDecisionType.REJECTION),
      overrides: decisionCount(DispatchDecisionType.OVERRIDE),
      assignments: assignments.length,
      completedAssignments: assignments.filter((assignment) => assignment.status === AssignmentStatus.COMPLETED).length,
      rejectedAssignments: assignments.filter((assignment) => assignment.status === AssignmentStatus.REJECTED).length,
      averagePickupEtaMinutes: pickupEtas.length ? round(pickupEtas.reduce((sum, value) => sum + value, 0) / pickupEtas.length) : null,
    },
    delayAndExceptions: {
      delayedDeliveries: delayed.length,
      averageDelayMinutes: delayMinutes.length ? round(delayMinutes.reduce((sum, value) => sum + value, 0) / delayMinutes.length) : null,
      exceptionCount: orders.reduce((sum, order) => sum + order.deliveryExceptions.length, 0),
      reasons: [...exceptionReasons.entries()].map(([reason, count]) => ({ reason, count })).sort((left, right) => right.count - left.count),
    },
  }
}

export async function exportOperationalReport(context: AuthenticationContext, query: ReportQuery) {
  const orders = await prisma.order.findMany({
    where: rangeWhere(context, query),
    orderBy: { requestedAt: 'desc' },
    take: 10_000,
    select: {
      referenceCode: true,
      externalReference: true,
      customerName: true,
      status: true,
      priority: true,
      requestedAt: true,
      promisedDeliveryAt: true,
      deliveredAt: true,
      deliveryExceptions: { select: { reason: true } },
      assignments: { where: { status: { in: activeAssignmentStatuses } }, orderBy: { createdAt: 'desc' }, take: 1, select: { driver: { select: { referenceCode: true, name: true } } } },
    },
  })
  return toCsv(
    ['reference_code', 'external_reference', 'customer_name', 'status', 'priority', 'requested_at', 'promised_delivery_at', 'delivered_at', 'delivery_duration_minutes', 'delay_minutes', 'driver_reference', 'driver_name', 'exception_count', 'exception_reasons'],
    orders.map((order) => [
      order.referenceCode,
      order.externalReference,
      order.customerName,
      order.status.toLowerCase(),
      order.priority.toLowerCase(),
      order.requestedAt.toISOString(),
      order.promisedDeliveryAt?.toISOString() ?? null,
      order.deliveredAt?.toISOString() ?? null,
      order.deliveredAt ? round(minutesBetween(order.requestedAt, order.deliveredAt)) : null,
      order.deliveredAt && order.promisedDeliveryAt && order.deliveredAt > order.promisedDeliveryAt ? round(minutesBetween(order.promisedDeliveryAt, order.deliveredAt)) : null,
      order.assignments[0]?.driver.referenceCode ?? null,
      order.assignments[0]?.driver.name ?? null,
      order.deliveryExceptions.length,
      order.deliveryExceptions.map((exception) => exception.reason.toLowerCase()).join('|'),
    ]),
  )
}
