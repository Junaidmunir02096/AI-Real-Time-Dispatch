import { prisma } from '../database/prisma.js'
import { AssignmentStatus, DeliveryEventType, DriverStatus } from '../generated/prisma/enums.js'

/**
 * Get analytics report for a date range and organization
 */
export async function getAnalyticsReport(organizationId: string, range: '7d' | '30d' = '7d') {
  const now = new Date()
  const start = new Date()
  if (range === '7d') {
    start.setDate(now.getDate() - 7)
  } else {
    start.setMonth(now.getMonth() - 1)
  }
  start.setHours(0, 0, 0, 0)
  now.setHours(23, 59, 59, 999)

  // 1. Count completed deliveries within range
  const completedDeliveries = await prisma.deliveryEvent.count({
    where: {
      type: DeliveryEventType.DELIVERED,
      occurredAt: { gte: start, lte: now },
      organizationId,
    },
  })

  // 2. Count cancelled deliveries within range
  const cancelledDeliveries = await prisma.deliveryEvent.count({
    where: {
      type: DeliveryEventType.CANCELLED,
      occurredAt: { gte: start, lte: now },
      organizationId,
    },
  })

  // 3. On-time delivery rate
  // delivered orders where delivered_at <= promised_delivery_at
  const onTimeResult = await prisma.$queryRaw<
    { evaluated: bigint; on_time: bigint }[]
  >`
    SELECT
      COUNT(*)::bigint AS evaluated,
      COUNT(*) FILTER (WHERE "delivered_at" <= "promised_delivery_at")::bigint AS on_time
    FROM "delivery_events"
    WHERE "type" = 'delivered'
      AND "organization_id" = ${organizationId}::uuid
      AND "occurred_at" BETWEEN ${start}::timestamptz AND ${now}::timestamptz
  `

  const evaluatedDeliveries = Number(onTimeResult[0]?.evaluated ?? 0n)
  const onTimeDeliveries = Number(onTimeResult[0]?.on_time ?? 0n)
  const onTimeRate = evaluatedDeliveries === 0 ? null : Number(((onTimeDeliveries / evaluatedDeliveries) * 100).toFixed(2))

  // 4. Average pickup and delivery duration
  // Calculate based on assignment start/completed timestamps
  const assignmentDurations = await prisma.assignment.findMany({
    where: {
      status: AssignmentStatus.COMPLETED,
      startedAt: { not: null },
      completedAt: { not: null },
      createdAt: { gte: start, lte: now },
    },
    select: {
      startedAt: true,
      completedAt: true,
    },
  })

  const durations: number[] = []
  for (const assignment of assignmentDurations) {
    const startMs = assignment.startedAt?.getTime() ?? 0
    const endMs = assignment.completedAt?.getTime() ?? 0
    const durationMs = endMs - startMs
    if (durationMs > 0) {
      const durationMinutes = Math.round(durationMs / 60000)
      durations.push(durationMinutes)
    }
  }

  const avgPickupDuration = durations.length > 0
    ? Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(2))
    : null

  // 5. Driver utilization: active assignments / available drivers
  const [activeAssignments, availableDrivers] = await prisma.$transaction([
    prisma.assignment.count({
      where: {
        status: AssignmentStatus.ACTIVE,
        createdAt: { gte: start, lte: now },
      },
    }),
    prisma.driver.count({
      where: {
        organizationId,
        isActive: true,
        status: DriverStatus.AVAILABLE,
      },
    }),
  ])

  const driverUtilization = availableDrivers > 0
    ? Number((activeAssignments / availableDrivers * 100).toFixed(2))
    : null

  // 6. Recent deliveries (last 10)
  const recentDeliveries = await prisma.deliveryEvent.findMany({
    where: {
      type: DeliveryEventType.DELIVERED,
      occurredAt: { gte: start, lte: now },
      organizationId,
    },
    include: {
      order: {
        select: {
          id: true,
          referenceCode: true,
          customerName: true,
        },
      },
      assignment: {
        select: {
          driver: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
    orderBy: { occurredAt: 'desc' },
    take: 10,
  })

  // 7. Performance trend points (daily counts)
  const trendPoints = await prisma.$queryRaw<
    { day: string; deliveries: number; on_time: number }[]
  >`
    SELECT
      to_char("occurred_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "day",
      COUNT(*)::bigint AS deliveries,
      COUNT(*) FILTER (WHERE "delivered_at" <= "promised_delivery_at")::bigint AS on_time
    FROM "delivery_events"
    WHERE "type" = 'delivered'
      AND "organization_id" = ${organizationId}::uuid
      AND "occurred_at" BETWEEN ${start}::timestamptz AND ${now}::timestamptz
    GROUP BY to_char("occurred_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD')
    ORDER BY "day" ASC
    LIMIT 30
  `

  return {
    range,
    summary: {
      completedDeliveries: String(completedDeliveries),
      cancelledDeliveries: String(cancelledDeliveries),
      onTimeRate: onTimeRate !== null ? String(onTimeRate) : 'null',
      driverUtilization: driverUtilization !== null ? String(driverUtilization) : 'null',
    },
    onTimeRate,
    averagePickupDuration: avgPickupDuration,
    driverUtilization,
    evaluatedDeliveries: evaluatedDeliveries,
    onTimeDeliveries: onTimeDeliveries,
    trendPoints,
    recentDeliveries,
  }
}

/**
 * Get dashboard metrics (short form for the StatCard components)
 */
export async function getDashboardMetrics(organizationId: string) {
  const report = await getAnalyticsReport(organizationId, '7d')

  const metrics = [
    {
      id: 'activeDeliveries' as const,
      label: 'Completed Deliveries',
      value: report.summary.completedDeliveries,
      trend:
        report.summary.completedDeliveries !== 'null' &&
        Number(report.summary.completedDeliveries) > 0 &&
        Number(report.summary.onTimeRate) >= 80
          ? 'positive'
          : 'neutral',
    },
    {
      id: 'onlineDrivers' as const,
      label: 'Available Drivers',
      value:
        report.summary.driverUtilization !== 'null'
          ? `${Number(report.summary.driverUtilization)}% utilization`
          : 'unavailable',
      trend: 'neutral',
    },
    {
      id: 'averageEta' as const,
      label: 'Avg Pickup ETA',
      value:
        report.averagePickupDuration !== null
          ? `${report.averagePickupDuration} min`
          : 'unavailable',
      trend: 'neutral',
    },
    {
      id: 'onTimeRate' as const,
      label: 'On-Time Rate',
      value:
        report.onTimeRate !== null ? `${report.onTimeRate}%` : 'unavailable',
      trend:
        report.onTimeRate !== null && Number(report.onTimeRate) >= 80
          ? 'positive'
          : report.onTimeRate !== null && Number(report.onTimeRate) >= 50
          ? 'neutral'
          : 'negative',
    },
  ]

  return {
    metrics,
    onTimeRate: report.onTimeRate,
    completedDeliveries: Number(report.summary.completedDeliveries),
    cancelledDeliveries: Number(report.summary.cancelledDeliveries),
    driverUtilization: report.driverUtilization,
  }
}