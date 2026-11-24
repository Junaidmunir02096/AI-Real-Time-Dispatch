import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test, { after } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, DispatchDecisionType, DriverStatus, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'
import { env } from '../src/config/env.js'
import { generateCsrfToken, generateSessionToken, hashSessionToken } from '../src/security/session-token.js'

const record = (value: unknown): Record<string, unknown> => {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), 'Expected a JSON object')
  return value as Record<string, unknown>
}

const createAdmin = async (organizationId: string, label: string, password: string) => prisma.user.create({
  data: {
    organizationId,
    email: `${label.toLowerCase().replaceAll(' ', '-')}-${randomUUID()}@dispatchiq.test`,
    displayName: label,
    role: UserRole.ADMIN,
    passwordHash: await hashPassword(password),
  },
})

after(async () => {
  await disconnectDatabase()
})

test('dispatch approval is authorized and safe under concurrent approval', { concurrency: false }, async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const userIds: string[] = []
  const orderIds: string[] = []
  let driverId: string | null = null
  let driverLocationId: string | null = null

  try {
    const adminA = await createAdmin(organization.id, 'Concurrent Admin A', password)
    const adminB = await createAdmin(organization.id, 'Concurrent Admin B', password)
    userIds.push(adminA.id, adminB.id)

    const driver = await prisma.driver.create({
      data: {
        organizationId: organization.id,
        referenceCode: `TEST-${randomUUID().slice(0, 8)}`,
        name: 'Concurrent Approval Driver',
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
        customerName: 'Concurrent Approval Customer',
        pickupLabel: 'Test pickup',
        pickupLatitude: 31.52,
        pickupLongitude: 74.35,
        dropoffLabel: 'Test drop-off',
        dropoffLatitude: 31.51,
        dropoffLongitude: 74.34,
        priority: 'NORMAL',
        status: OrderStatus.UNASSIGNED,
        promisedDeliveryAt: new Date(Date.now() + 60 * 60 * 1000),
        estimatedDeliveryMinutes: 20,
      },
    })
    orderIds.push(order.id)

    const agentA = request.agent(app)
    const agentB = request.agent(app)
    const loginA = await agentA.post('/api/v1/auth/login').send({ email: adminA.email, password }).expect(200)
    const loginB = await agentB.post('/api/v1/auth/login').send({ email: adminB.email, password }).expect(200)
    const csrfA = loginA.body.data.csrfToken as string
    const csrfB = loginB.body.data.csrfToken as string

    const recommendation = await agentA.post(`/api/v1/dispatch/orders/${order.id}/recommendation`).expect(200)
    assert.equal(recommendation.body.data.candidates[0].driverId, driver.id)

    const results = await Promise.all([
      agentA.post(`/api/v1/dispatch/orders/${order.id}/approve`).set('X-CSRF-Token', csrfA),
      agentB.post(`/api/v1/dispatch/orders/${order.id}/approve`).set('X-CSRF-Token', csrfB),
    ])
    assert.deepEqual(results.map((result) => result.status).sort((a, b) => a - b), [200, 409])

    const conflict = results.find((result) => result.status === 409)
    assert.ok(conflict)
    assert.equal(conflict.body.error.code, 'DISPATCH_CONFLICT')

    const persisted = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { assignments: true } })
    assert.equal(persisted.status, OrderStatus.ASSIGNED)
    assert.equal(persisted.version, order.version + 1)
    assert.equal(persisted.assignments.length, 1)
    const assignment = persisted.assignments[0]
    assert.ok(assignment)
    assert.equal(assignment.status, AssignmentStatus.APPROVED)
    assert.equal(assignment.driverId, driver.id)

    const decisions = await prisma.dispatchDecision.findMany({ where: { orderId: order.id } })
    assert.equal(decisions.length, 1)
    const decision = decisions[0]
    assert.ok(decision)
    assert.equal(decision.type, DispatchDecisionType.APPROVAL)
    assert.equal(decision.driverId, driver.id)
    assert.equal(decision.policyVersion, 'workload-aware-v1')
    assert.ok(decision.score !== null)
    assert.equal(Number(decision.score), 0)
    assert.equal(decision.pickupEtaMinutes, 0)
    assert.ok(decision.actorUserId === adminA.id || decision.actorUserId === adminB.id)
    const factors = record(decision.factors)
    assert.equal(factors.candidateScore, 0)
    assert.equal(factors.mode, 'manual')
    assert.equal(record(factors.policyVersions).nearestEligible, 'nearest-eligible-v1')
    assert.equal(record(factors.policyVersions).workloadAware, 'workload-aware-v1')

    const assignedAudits = await prisma.auditLog.findMany({ where: { action: 'dispatch.guarded.assigned', entityId: assignment.id } })
    assert.equal(assignedAudits.length, 1)
    const assignedAudit = assignedAudits[0]
    assert.ok(assignedAudit)
    assert.equal(assignedAudit.actorUserId, decision.actorUserId)
    assert.ok(assignedAudit.requestId && assignedAudit.requestId.length > 0)
    const auditDetails = record(assignedAudit.details)
    assert.equal(auditDetails.orderId, order.id)
    assert.equal(auditDetails.driverId, driver.id)
    assert.equal(auditDetails.policyVersion, 'workload-aware-v1')
    assert.equal(auditDetails.mode, 'manual')

    const driverUser = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email: `wrong-role-${randomUUID()}@dispatchiq.test`,
        displayName: 'Wrong Role Driver',
        role: UserRole.DRIVER,
      },
    })
    userIds.push(driverUser.id)
    const rawDriverSession = generateSessionToken()
    await prisma.session.create({
      data: {
        userId: driverUser.id,
        tokenHash: hashSessionToken(rawDriverSession),
        csrfToken: generateCsrfToken(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    })
    await request(app)
      .post(`/api/v1/dispatch/orders/${order.id}/approve`)
      .set('Cookie', `${env.SESSION_COOKIE_NAME}=${rawDriverSession}`)
      .expect(403)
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
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } })
    await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  }
})

test('driver can accept or reject an approved assignment through the portal API', { concurrency: false }, async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const driverUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: `portal-assignment-${randomUUID()}@dispatchiq.test`,
      displayName: 'Portal Assignment Driver',
      role: UserRole.DRIVER,
      passwordHash: await hashPassword(password),
    },
  })
  const driver = await prisma.driver.create({
    data: {
      organizationId: organization.id,
      userId: driverUser.id,
      referenceCode: `TEST-${randomUUID().slice(0, 8)}`,
      name: 'Portal Assignment Driver',
      isActive: true,
      isOnDuty: true,
      status: DriverStatus.AVAILABLE,
      vehicleLabel: `TEST-${randomUUID().slice(0, 8)}`,
      vehicleType: 'Test vehicle',
      capacity: 3,
    },
  })
  const orderIds: string[] = []
  try {
    const createAssignedOrder = async (reference: string) => {
      const order = await prisma.order.create({
        data: {
          organizationId: organization.id,
          referenceCode: reference,
          customerName: 'Portal Assignment Customer',
          pickupLabel: 'Portal pickup',
          dropoffLabel: 'Portal drop-off',
          status: OrderStatus.ASSIGNED,
          estimatedDeliveryMinutes: 20,
          assignments: {
            create: {
              organizationId: organization.id,
              driverId: driver.id,
              status: AssignmentStatus.APPROVED,
            },
          },
        },
      })
      orderIds.push(order.id)
      return order
    }
    const acceptedOrder = await createAssignedOrder(`TEST-${randomUUID().slice(0, 8)}`)
    const racedOrder = await createAssignedOrder(`TEST-${randomUUID().slice(0, 8)}`)
    const rejectedOrder = await createAssignedOrder(`TEST-${randomUUID().slice(0, 8)}`)
    const agent = request.agent(app)
    const login = await agent.post('/api/v1/auth/login').send({ email: driverUser.email, password }).expect(200)
    const csrfToken = login.body.data.csrfToken as string

    await agent.post(`/api/v1/driver/orders/${acceptedOrder.id}/accept`).set('X-CSRF-Token', csrfToken).send({ action: 'accept' }).expect(200)
    const acceptedAssignment = await prisma.assignment.findFirstOrThrow({ where: { orderId: acceptedOrder.id } })
    assert.equal(acceptedAssignment.status, AssignmentStatus.ACTIVE)

    await agent.post(`/api/v1/driver/orders/${acceptedOrder.id}/accept`).set('X-CSRF-Token', csrfToken).send({ action: 'accept' }).expect(409)

    const raceResults = await Promise.all([
      agent.post(`/api/v1/driver/orders/${racedOrder.id}/accept`).set('X-CSRF-Token', csrfToken).send({ action: 'accept' }),
      agent.post(`/api/v1/driver/orders/${racedOrder.id}/accept`).set('X-CSRF-Token', csrfToken).send({ action: 'accept' }),
    ])
    assert.deepEqual(raceResults.map((result) => result.status).sort((a, b) => a - b), [200, 409])
    const raceConflict = raceResults.find((result) => result.status === 409)
    assert.ok(raceConflict)
    assert.equal(raceConflict.body.error.code, 'ALREADY_ACCEPTED')
    const racedAssignment = await prisma.assignment.findFirstOrThrow({ where: { orderId: racedOrder.id } })
    assert.equal(racedAssignment.status, AssignmentStatus.ACTIVE)
    assert.equal(racedAssignment.version, 2)

    await agent.post(`/api/v1/driver/orders/${rejectedOrder.id}/reject`).set('X-CSRF-Token', csrfToken).send({ action: 'reject' }).expect(200)
    const rejectedAssignment = await prisma.assignment.findFirstOrThrow({ where: { orderId: rejectedOrder.id } })
    const rejectedOrderRecord = await prisma.order.findUniqueOrThrow({ where: { id: rejectedOrder.id } })
    assert.equal(rejectedAssignment.status, AssignmentStatus.REJECTED)
    assert.equal(rejectedOrderRecord.status, OrderStatus.UNASSIGNED)
  } finally {
    await prisma.deliveryEvent.deleteMany({ where: { orderId: { in: orderIds } } })
    await prisma.assignment.deleteMany({ where: { orderId: { in: orderIds } } })
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } })
    await prisma.driver.delete({ where: { id: driver.id } })
    await prisma.session.deleteMany({ where: { userId: driverUser.id } })
    await prisma.notification.deleteMany({ where: { resourceId: { in: orderIds } } })
    await prisma.auditLog.deleteMany({ where: { actorUserId: driverUser.id } })
    await prisma.user.delete({ where: { id: driverUser.id } })
  }
})
