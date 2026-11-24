import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test, { after } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { DispatchDecisionType, DriverStatus, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

const record = (value: unknown): Record<string, unknown> => {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), 'Expected a JSON object')
  return value as Record<string, unknown>
}

after(async () => {
  await disconnectDatabase()
})

test('approval persists an inspectable dispatch decision and audit record', { concurrency: false }, async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  let userId: string | null = null
  let driverId: string | null = null
  let driverLocationId: string | null = null
  const orderIds: string[] = []

  try {
    const admin = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email: `audit-admin-${randomUUID()}@dispatchiq.test`,
        displayName: 'Audit Verification Admin',
        role: UserRole.ADMIN,
        passwordHash: await hashPassword(password),
      },
    })
    userId = admin.id

    const driver = await prisma.driver.create({
      data: {
        organizationId: organization.id,
        referenceCode: `TEST-${randomUUID().slice(0, 8)}`,
        name: 'Audit Verification Driver',
        isActive: true,
        isOnDuty: true,
        status: DriverStatus.AVAILABLE,
        vehicleLabel: `TEST-${randomUUID().slice(0, 8)}`,
        vehicleType: 'Test vehicle',
        capacity: 3,
      },
    })
    driverId = driver.id
    const location = await prisma.driverLocation.create({
      data: {
        organizationId: organization.id,
        driverId: driver.id,
        latitude: 31.52,
        longitude: 74.35,
        accuracyMeters: 10,
        recordedAt: new Date(),
      },
    })
    driverLocationId = location.id

    const order = await prisma.order.create({
      data: {
        organizationId: organization.id,
        referenceCode: `TEST-${randomUUID().slice(0, 8)}`,
        customerName: 'Audit Verification Customer',
        pickupLabel: 'Audit pickup',
        pickupLatitude: 31.52,
        pickupLongitude: 74.35,
        dropoffLabel: 'Audit drop-off',
        dropoffLatitude: 31.51,
        dropoffLongitude: 74.34,
        priority: 'NORMAL',
        status: OrderStatus.UNASSIGNED,
        promisedDeliveryAt: new Date(Date.now() + 60 * 60 * 1000),
        estimatedDeliveryMinutes: 20,
      },
    })
    orderIds.push(order.id)

    const agent = request.agent(app)
    const login = await agent.post('/api/v1/auth/login').send({ email: admin.email, password }).expect(200)
    const csrfToken = login.body.data.csrfToken as string

    await agent.post(`/api/v1/dispatch/orders/${order.id}/recommendation`).expect(200)
    const approval = await agent.post(`/api/v1/dispatch/orders/${order.id}/approve`).set('X-CSRF-Token', csrfToken).expect(200)
    assert.equal(approval.body.data.mode, 'manual')
    assert.equal(approval.body.data.assigned, true)
    assert.equal(approval.body.data.assignment.driverId, driver.id)
    const assignmentId = approval.body.data.assignment.id as string

    const decisions = await prisma.dispatchDecision.findMany({ where: { orderId: order.id } })
    assert.equal(decisions.length, 1)
    const decision = decisions[0]
    assert.ok(decision)
    assert.equal(decision.orderId, order.id)
    assert.equal(decision.driverId, driver.id)
    assert.equal(decision.actorUserId, admin.id)
    assert.equal(decision.type, DispatchDecisionType.APPROVAL)
    assert.equal(decision.policyVersion, 'workload-aware-v1')
    assert.equal(decision.pickupEtaMinutes, 0)
    assert.ok(decision.score !== null)
    assert.equal(Number(decision.score), 0)
    assert.equal(decision.reason, 'At least one driver satisfies all guarded assignment constraints.')

    const factors = record(decision.factors)
    assert.equal(factors.candidateScore, 0)
    assert.equal(factors.pickupEtaMinutes, 0)
    assert.equal(factors.activeOrderCount, 0)
    assert.equal(factors.capacity, 3)
    assert.equal(factors.mode, 'manual')
    assert.equal(factors.nearestEligibleDriverId, driver.id)
    assert.deepEqual(factors.reasons, ['fresh_location', 'within_capacity', 'within_pickup_eta', 'deadline_safe'])
    const policyVersions = record(factors.policyVersions)
    assert.equal(policyVersions.nearestEligible, 'nearest-eligible-v1')
    assert.equal(policyVersions.workloadAware, 'workload-aware-v1')

    const previewAudits = await prisma.auditLog.findMany({ where: { action: 'dispatch.guarded.previewed', entityId: order.id } })
    assert.equal(previewAudits.length, 1)
    assert.equal(previewAudits[0]?.actorUserId, admin.id)
    const previewDetails = record(previewAudits[0]?.details)
    assert.equal(previewDetails.nearestEligibleDriverId, driver.id)
    assert.equal(previewDetails.workloadAwareDriverId, driver.id)

    const approvalAudits = await prisma.auditLog.findMany({ where: { action: 'dispatch.guarded.assigned', entityId: assignmentId } })
    assert.equal(approvalAudits.length, 1)
    const approvalAudit = approvalAudits[0]
    assert.ok(approvalAudit)
    assert.equal(approvalAudit.actorUserId, admin.id)
    assert.equal(approvalAudit.entityType, 'assignment')
    assert.ok(approvalAudit.requestId && approvalAudit.requestId.length > 0)
    const approvalDetails = record(approvalAudit.details)
    assert.equal(approvalDetails.orderId, order.id)
    assert.equal(approvalDetails.driverId, driver.id)
    assert.equal(approvalDetails.pickupEtaMinutes, 0)
    assert.equal(approvalDetails.policyVersion, 'workload-aware-v1')
    assert.equal(approvalDetails.nearestEligibleDriverId, driver.id)
    assert.equal(approvalDetails.mode, 'manual')
  } finally {
    if (orderIds.length > 0) {
      await prisma.notification.deleteMany({ where: { resourceId: { in: orderIds } } })
      await prisma.deliveryEvent.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.dispatchDecision.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.assignment.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } })
    }
    if (driverLocationId) await prisma.driverLocation.delete({ where: { id: driverLocationId } })
    if (driverId) await prisma.driver.delete({ where: { id: driverId } })
    if (userId) {
      await prisma.session.deleteMany({ where: { userId } })
      await prisma.auditLog.deleteMany({ where: { actorUserId: userId } })
      await prisma.user.delete({ where: { id: userId } })
    }
  }
})
