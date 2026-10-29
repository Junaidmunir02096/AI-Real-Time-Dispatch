import { prisma } from '../database/prisma.js'
import { DriverStatus, OrderStatus } from '../generated/prisma/enums.js'

interface OnTimeRow {
  evaluated: bigint
  on_time: bigint
}

export async function getDashboardMetrics(organizationId: string) {
  return prisma.$transaction(async (transaction) => {
    const totalDrivers = await transaction.driver.count({ where: { organizationId, isActive: true } })
    const availableDrivers = await transaction.driver.count({ where: { organizationId, isActive: true, status: DriverStatus.AVAILABLE } })
    const activeDeliveries = await transaction.order.count({ where: { organizationId, status: { in: [OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT] } } })
    const completedDeliveries = await transaction.order.count({ where: { organizationId, status: OrderStatus.DELIVERED } })
    const pendingRequests = await transaction.order.count({ where: { organizationId, status: OrderStatus.UNASSIGNED } })
    const onTimeRows = await transaction.$queryRaw<OnTimeRow[]>`
      SELECT
        COUNT(*)::bigint AS evaluated,
        COUNT(*) FILTER (WHERE "delivered_at" <= "promised_delivery_at")::bigint AS on_time
      FROM "orders"
      WHERE "organization_id" = ${organizationId}::uuid
        AND "status" = 'delivered'
        AND "delivered_at" IS NOT NULL
        AND "promised_delivery_at" IS NOT NULL
    `

    const evaluatedDeliveries = Number(onTimeRows[0]?.evaluated ?? 0n)
    const onTimeDeliveries = Number(onTimeRows[0]?.on_time ?? 0n)

    return {
      totalDrivers,
      availableDrivers,
      activeDeliveries,
      completedDeliveries,
      pendingRequests,
      onTime: {
        evaluatedDeliveries,
        onTimeDeliveries,
        rate: evaluatedDeliveries === 0 ? null : Number(((onTimeDeliveries / evaluatedDeliveries) * 100).toFixed(2)),
      },
    }
  })
}
