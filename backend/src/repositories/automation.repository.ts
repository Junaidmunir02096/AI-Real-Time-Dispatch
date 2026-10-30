import type { DatabaseClient } from '../database/prisma.js'
import type { Prisma } from '../generated/prisma/client.js'
import { AutomationMode, AutomationRunStatus, AutomationWorkflowKey } from '../generated/prisma/enums.js'

export const automationPolicyInclude = { runs: { orderBy: { createdAt: 'desc' as const }, take: 20 } } satisfies Prisma.AutomationPolicyInclude

export function listPolicies(database: DatabaseClient, organizationId: string) {
  return database.automationPolicy.findMany({ where: { organizationId }, include: automationPolicyInclude, orderBy: { workflow: 'asc' } })
}

export function findPolicy(database: DatabaseClient, organizationId: string, workflow: AutomationWorkflowKey) {
  return database.automationPolicy.findUnique({ where: { organizationId_workflow: { organizationId, workflow } }, include: automationPolicyInclude })
}

export function upsertPolicy(database: DatabaseClient, organizationId: string, workflow: AutomationWorkflowKey, data: Prisma.AutomationPolicyUncheckedCreateInput) {
  return database.automationPolicy.upsert({
    where: { organizationId_workflow: { organizationId, workflow } },
    create: data,
    update: { mode: data.mode ?? AutomationMode.DISABLED, maxRetries: data.maxRetries ?? 3, maxPickupEtaMinutes: data.maxPickupEtaMinutes ?? 45, maxActiveOrders: data.maxActiveOrders ?? 3, locationFreshnessSeconds: data.locationFreshnessSeconds ?? 300, ...(data.updatedByUserId === undefined ? {} : { updatedByUserId: data.updatedByUserId }) },
    include: automationPolicyInclude,
  })
}

export function findRun(database: DatabaseClient, organizationId: string, runId: string) {
  return database.automationRun.findFirst({ where: { id: runId, organizationId }, include: { policy: true } })
}

export function listRuns(database: DatabaseClient, organizationId: string, workflow?: AutomationWorkflowKey, status?: AutomationRunStatus) {
  return database.automationRun.findMany({ where: { organizationId, ...(workflow ? { workflow } : {}), ...(status ? { status } : {}) }, orderBy: { createdAt: 'desc' }, take: 100, include: { policy: true } })
}

export { AutomationRunStatus }
