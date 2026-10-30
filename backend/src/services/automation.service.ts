import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { AutomationMode, AutomationRunStatus, AutomationWorkflowKey } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { findPolicy, listPolicies, listRuns, upsertPolicy } from '../repositories/automation.repository.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { AutomationEventInput } from '../validators/automation.validators.js'
import { hasPrismaErrorCode } from '../utils/prisma-error.js'

const workflowLabels: Record<AutomationWorkflowKey, string> = {
  [AutomationWorkflowKey.NEW_ORDER_DISPATCH_RECOMMENDATION]: 'New-order dispatch recommendation',
  [AutomationWorkflowKey.SAFE_AUTOMATIC_ORDER_ASSIGNMENT]: 'Safe automatic order assignment',
  [AutomationWorkflowKey.DELAY_RISK_MONITORING]: 'Delay risk monitoring',
  [AutomationWorkflowKey.OFFLINE_DRIVER_DETECTION]: 'Offline driver detection',
  [AutomationWorkflowKey.RECOVERY_RECOMMENDATION]: 'Recovery recommendation',
  [AutomationWorkflowKey.DAILY_OPERATIONAL_SUMMARY]: 'Daily operational summary',
}

const workflowMap: Record<string, AutomationWorkflowKey> = Object.fromEntries(Object.values(AutomationWorkflowKey).map((value) => [value.toLowerCase(), value])) as Record<string, AutomationWorkflowKey>
const modeMap: Record<string, AutomationMode> = { disabled: AutomationMode.DISABLED, recommend: AutomationMode.RECOMMEND, auto: AutomationMode.AUTO }
const statusMap: Record<string, AutomationRunStatus> = Object.fromEntries(Object.values(AutomationRunStatus).map((value) => [value.toLowerCase(), value])) as Record<string, AutomationRunStatus>

const toPolicyDto = (policy: { id: string; workflow: AutomationWorkflowKey; mode: AutomationMode; isPaused: boolean; maxRetries: number; maxPickupEtaMinutes: number; maxActiveOrders: number; locationFreshnessSeconds: number; updatedAt: Date }) => ({
  id: policy.id,
  workflow: policy.workflow.toLowerCase(),
  label: workflowLabels[policy.workflow],
  mode: policy.mode.toLowerCase(),
  isPaused: policy.isPaused,
  maxRetries: policy.maxRetries,
  maxPickupEtaMinutes: policy.maxPickupEtaMinutes,
  maxActiveOrders: policy.maxActiveOrders,
  locationFreshnessSeconds: policy.locationFreshnessSeconds,
  updatedAt: policy.updatedAt.toISOString(),
})

const toRunDto = (run: { id: string; workflow: AutomationWorkflowKey; eventKey: string; mode: AutomationMode; status: AutomationRunStatus; attempt: number; maxRetries: number; triggerReason: string; result: unknown; errorMessage: string | null; startedAt: Date | null; completedAt: Date | null; createdAt: Date }) => ({
  id: run.id,
  workflow: run.workflow.toLowerCase(),
  label: workflowLabels[run.workflow],
  eventKey: run.eventKey,
  mode: run.mode.toLowerCase(),
  status: run.status.toLowerCase(),
  attempt: run.attempt,
  maxRetries: run.maxRetries,
  triggerReason: run.triggerReason,
  result: run.result,
  errorMessage: run.errorMessage,
  startedAt: run.startedAt?.toISOString() ?? null,
  completedAt: run.completedAt?.toISOString() ?? null,
  createdAt: run.createdAt.toISOString(),
})

export async function getAutomationCenter(context: AuthenticationContext, workflow?: string, status?: string) {
  const organizationId = context.user.organization.id
  const [policies, runs] = await Promise.all([
    listPolicies(prisma, organizationId),
    listRuns(prisma, organizationId, workflow ? workflowMap[workflow] : undefined, status ? statusMap[status] : undefined),
  ])
  const configured = new Map(policies.map((policy) => [policy.workflow, policy]))
  const allPolicies = Object.values(AutomationWorkflowKey).map((key) => configured.get(key) ?? ({
    id: `default-${key.toLowerCase()}`,
    workflow: key.toLowerCase(),
    label: workflowLabels[key],
    mode: 'disabled',
    isPaused: false,
    maxRetries: 3,
    maxPickupEtaMinutes: 45,
    maxActiveOrders: 3,
    locationFreshnessSeconds: 300,
    updatedAt: new Date(0).toISOString(),
  }))
  return { policies: allPolicies.map((policy) => 'workflow' in policy && typeof policy.workflow === 'string' && policy.workflow === policy.workflow.toLowerCase() ? policy : toPolicyDto(policy as Awaited<ReturnType<typeof listPolicies>>[number])), runs: runs.map(toRunDto) }
}

export async function updateAutomationPolicy(context: AuthenticationContext, workflow: string, mode: string, maxRetries: number, maxPickupEtaMinutes: number, maxActiveOrders: number, locationFreshnessSeconds: number, requestId: string) {
  const mappedWorkflow = workflowMap[workflow]
  const mappedMode = modeMap[mode]
  if (!mappedWorkflow || !mappedMode) throw new AppError({ code: 'AUTOMATION_POLICY_INVALID', message: 'Automation workflow or mode is invalid.', statusCode: 400 })
  const organizationId = context.user.organization.id
  const policy = await upsertPolicy(prisma, organizationId, mappedWorkflow, { organizationId, workflow: mappedWorkflow, mode: mappedMode, maxRetries, maxPickupEtaMinutes, maxActiveOrders, locationFreshnessSeconds, updatedByUserId: context.user.id })
  await createAuditLog(prisma, { organizationId, actorUserId: context.user.id, action: 'automation.policy.updated', entityType: 'automation_policy', entityId: policy.id, requestId, details: { workflow, mode, maxRetries } })
  return toPolicyDto(policy)
}

export async function pauseAutomationPolicy(context: AuthenticationContext, workflow: string, isPaused: boolean, requestId: string) {
  const mappedWorkflow = workflowMap[workflow]
  if (!mappedWorkflow) throw new AppError({ code: 'AUTOMATION_POLICY_INVALID', message: 'Automation workflow is invalid.', statusCode: 400 })
  const existing = await findPolicy(prisma, context.user.organization.id, mappedWorkflow)
  if (!existing) return updateAutomationPolicy(context, workflow, 'disabled', 3, 45, 3, 300, requestId)
  const policy = await prisma.automationPolicy.update({ where: { id: existing.id }, data: { isPaused, updatedByUserId: context.user.id }, include: { runs: { take: 20, orderBy: { createdAt: 'desc' as const } } } })
  await createAuditLog(prisma, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: isPaused ? 'automation.paused' : 'automation.resumed', entityType: 'automation_policy', entityId: policy.id, requestId, details: { workflow } })
  return toPolicyDto(policy)
}

export async function triggerAutomationEvent(context: AuthenticationContext, input: AutomationEventInput, requestId: string) {
  const workflow = workflowMap[input.workflow]
  if (!workflow) throw new AppError({ code: 'AUTOMATION_POLICY_INVALID', message: 'Automation workflow is invalid.', statusCode: 400 })
  const organizationId = context.user.organization.id
  const policy = await findPolicy(prisma, organizationId, workflow)
  if (!policy || policy.mode === AutomationMode.DISABLED || policy.isPaused) {
    if (!policy) throw new AppError({ code: 'AUTOMATION_DISABLED', message: 'This automation is disabled until an administrator configures it.', statusCode: 409 })
    const skipped = await prisma.automationRun.create({ data: { organizationId, policyId: policy.id, workflow, eventKey: input.eventKey, mode: policy.mode, status: AutomationRunStatus.SKIPPED, maxRetries: policy.maxRetries, triggerReason: input.triggerReason, completedAt: new Date() } }).catch((error: unknown) => hasPrismaErrorCode(error, 'P2002') ? null : Promise.reject(error))
    if (skipped) await createAuditLog(prisma, { organizationId, actorUserId: context.user.id, action: 'automation.run.skipped', entityType: 'automation_run', entityId: skipped.id, requestId, details: { workflow: input.workflow, reason: policy.isPaused ? 'paused' : 'disabled' } })
    return skipped ? toRunDto(skipped) : null
  }
  const existing = await prisma.automationRun.findUnique({ where: { organizationId_workflow_eventKey: { organizationId, workflow, eventKey: input.eventKey } }, include: { policy: true } })
  if (existing) return toRunDto(existing)
  const run = await prisma.automationRun.create({ data: { organizationId, policyId: policy.id, workflow, eventKey: input.eventKey, mode: policy.mode, status: AutomationRunStatus.RUNNING, attempt: 1, maxRetries: policy.maxRetries, triggerReason: input.triggerReason, startedAt: new Date() }, include: { policy: true } })
  try {
    if (input.shouldFail && process.env.NODE_ENV === 'test') throw new Error('Simulated automation handler failure.')
    const result = policy.mode === AutomationMode.RECOMMEND ? { decision: 'recommendation_recorded', requiresApproval: true } : { decision: 'safe_handler_completed', requiresApproval: false }
    const completed = await prisma.automationRun.update({ where: { id: run.id }, data: { status: AutomationRunStatus.SUCCEEDED, result, completedAt: new Date() }, include: { policy: true } })
    await createAuditLog(prisma, { organizationId, actorUserId: context.user.id, action: 'automation.run.succeeded', entityType: 'automation_run', entityId: run.id, requestId, details: { workflow: input.workflow, eventKey: input.eventKey, mode: policy.mode.toLowerCase() } })
    return toRunDto(completed)
  } catch (error: unknown) {
    const failedStatus = run.attempt >= run.maxRetries ? AutomationRunStatus.DEAD_LETTER : AutomationRunStatus.FAILED
    const failed = await prisma.automationRun.update({ where: { id: run.id }, data: { status: failedStatus, errorMessage: error instanceof Error ? error.message : 'Automation handler failed.', completedAt: new Date() }, include: { policy: true } })
    await createAuditLog(prisma, { organizationId, actorUserId: context.user.id, action: failedStatus === AutomationRunStatus.DEAD_LETTER ? 'automation.run.dead_letter' : 'automation.run.failed', entityType: 'automation_run', entityId: run.id, requestId, details: { workflow: input.workflow, attempt: run.attempt } })
    return toRunDto(failed)
  }
}

export async function emergencyStop(context: AuthenticationContext, requestId: string) {
  const result = await prisma.automationPolicy.updateMany({ where: { organizationId: context.user.organization.id }, data: { isPaused: true, updatedByUserId: context.user.id } })
  await createAuditLog(prisma, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'automation.emergency_stop', entityType: 'automation_policy', entityId: context.user.organization.id, requestId, details: { pausedPolicies: result.count } })
  return { pausedPolicies: result.count }
}

export { AutomationMode, AutomationRunStatus, AutomationWorkflowKey }
