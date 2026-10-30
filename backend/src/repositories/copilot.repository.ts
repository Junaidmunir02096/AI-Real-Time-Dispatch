import { prisma } from '../database/prisma.js'
import { DriverStatus, IncidentStatus, OrderStatus } from '../generated/prisma/enums.js'

export type CopilotIntent = 'delays' | 'incidents' | 'recommendations' | 'summary' | 'drivers' | 'orders'

export function classifyCopilotQuestion(question: string): CopilotIntent {
  const normalized = question.toLowerCase()
  if (/(incident|exception|alert|escalat)/.test(normalized)) return 'incidents'
  if (/(delay|late|overdue|at[- ]risk|behind)/.test(normalized)) return 'delays'
  if (/(recommend|assign|dispatch decision|why .*driver)/.test(normalized)) return 'recommendations'
  if (/(driver|fleet|available|offline|workload)/.test(normalized)) return 'drivers'
  if (/(order|delivery|shipment)/.test(normalized)) return 'orders'
  return 'summary'
}

export async function getCopilotToolContext(organizationId: string, intent: CopilotIntent) {
  const [orders, drivers, incidents, metrics, decisions] = await Promise.all([
    intent === 'drivers' ? Promise.resolve([]) : prisma.order.findMany({
      where: {
        organizationId,
        ...(intent === 'delays' ? { status: { in: [OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT] } } : {}),
      },
      select: { id: true, referenceCode: true, status: true, priority: true, estimatedDeliveryMinutes: true, promisedDeliveryAt: true, deliveredAt: true },
      orderBy: { updatedAt: 'desc' },
      take: intent === 'summary' ? 50 : 25,
    }),
    intent === 'orders' ? Promise.resolve([]) : prisma.driver.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, referenceCode: true, name: true, status: true, isOnDuty: true, assignments: { where: { status: { in: ['APPROVED', 'ACTIVE'] } }, select: { id: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    }),
    intent === 'drivers' || intent === 'orders' ? Promise.resolve([]) : prisma.operationalIncident.findMany({
      where: { organizationId, status: { in: [IncidentStatus.OPEN, IncidentStatus.ACKNOWLEDGED] } },
      select: { id: true, title: true, type: true, severity: true, status: true, explanation: true, order: { select: { id: true, referenceCode: true } }, driver: { select: { id: true, referenceCode: true } } },
      orderBy: [{ severity: 'desc' }, { lastSeenAt: 'desc' }],
      take: 25,
    }),
    prisma.$transaction(async (transaction) => {
      const totalOrders = await transaction.order.count({ where: { organizationId } })
      const activeOrders = await transaction.order.count({ where: { organizationId, status: { in: [OrderStatus.ASSIGNED, OrderStatus.IN_TRANSIT] } } })
      const deliveredOrders = await transaction.order.count({ where: { organizationId, status: OrderStatus.DELIVERED } })
      const availableDrivers = await transaction.driver.count({ where: { organizationId, isActive: true, status: DriverStatus.AVAILABLE } })
      const activeIncidents = await transaction.operationalIncident.count({ where: { organizationId, status: { in: [IncidentStatus.OPEN, IncidentStatus.ACKNOWLEDGED] } } })
      return { totalOrders, activeOrders, deliveredOrders, availableDrivers, activeIncidents }
    }),
    intent === 'recommendations' ? prisma.dispatchDecision.findMany({
      where: { organizationId },
      select: { id: true, type: true, reason: true, createdAt: true, order: { select: { id: true, referenceCode: true } }, driver: { select: { id: true, referenceCode: true } } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }) : Promise.resolve([]),
  ])

  return {
    tool: `read_${intent}_operations`,
    generatedAt: new Date().toISOString(),
    metrics,
    orders: orders.map((order) => ({
      id: order.id,
      referenceCode: order.referenceCode,
      status: order.status.toLowerCase(),
      priority: order.priority.toLowerCase(),
      estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
      promisedDeliveryAt: order.promisedDeliveryAt?.toISOString() ?? null,
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
    })),
    drivers: drivers.map((driver) => ({
      id: driver.id,
      referenceCode: driver.referenceCode,
      name: driver.name,
      status: driver.status.toLowerCase(),
      isOnDuty: driver.isOnDuty,
      activeOrderCount: driver.assignments.length,
    })),
    incidents: incidents.map((incident) => ({
      id: incident.id,
      title: incident.title,
      type: incident.type.toLowerCase(),
      severity: incident.severity.toLowerCase(),
      status: incident.status.toLowerCase(),
      explanation: incident.explanation,
      order: incident.order,
      driver: incident.driver,
    })),
    recommendations: decisions.map((decision) => ({
      id: decision.id,
      type: decision.type.toLowerCase(),
      reason: decision.reason,
      createdAt: decision.createdAt.toISOString(),
      order: decision.order,
      driver: decision.driver,
    })),
  }
}

export function getCopilotReferences(context: Awaited<ReturnType<typeof getCopilotToolContext>>) {
  const references = [
    ...context.orders.map((order) => ({ type: 'order' as const, id: order.id, label: order.referenceCode, path: `/orders?reference=${encodeURIComponent(order.referenceCode)}` })),
    ...context.incidents.map((incident) => ({ type: 'incident' as const, id: incident.id, label: incident.title, path: `/incidents?incident=${encodeURIComponent(incident.id)}` })),
  ]
  return references.slice(0, 10)
}

export function getCopilotUsageWindow() {
  const start = new Date()
  start.setUTCHours(0, 0, 0, 0)
  return start
}

export async function getCopilotUsage(userId: string, start: Date) {
  return prisma.copilotUsage.aggregate({
    where: { userId, createdAt: { gte: start } },
    _count: { _all: true },
    _sum: { estimatedCostUsd: true },
  })
}
