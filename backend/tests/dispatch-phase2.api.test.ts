import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, DriverStatus, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'
import { env } from '../src/config/env.js'
import { generateCsrfToken, generateSessionToken, hashSessionToken } from '../src/security/session-token.js'

test('dispatch approval is authorized and safe under concurrent approval', { concurrency: false }, async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const userIds: string[] = []
  const orderIds: string[] = []
  let driverId: string | null = null
  let driverLocationId: string | null = null

  const createAdmin = async (label: string) => {
    const user = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email: `${label.toLowerCase().replaceAll(' ', '-')}-${randomUUID()}@dispatchiq.test`,
        displayName: label,
        role: UserRole.ADMIN,
        passwordHash: await hashPassword(password),
      },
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
        const rejectedOrder = await createAssignedOrder(`TEST-${randomUUID().slice(0, 8)}`)
        const agent = request.agent(app)
        const login = await agent.post('/api/v1/auth/login').send({ email: driverUser.email, password }).expect(200)
        const csrfToken = login.body.data.csrfToken as string

        await agent.post(`/api/v1/driver/orders/${acceptedOrder.id}/accept`).set('X-CSRF-Token', csrfToken).send({ action: 'accept' }).expect(200)
        const acceptedAssignment = await prisma.assignment.findFirstOrThrow({ where: { orderId: acceptedOrder.id } })
        assert.equal(acceptedAssignment.status, AssignmentStatus.ACTIVE)

        await agent.post(`/api/v1/driver/orders/${acceptedOrder.id}/accept`).set('X-CSRF-Token', csrfToken).send({ action: 'accept' }).expect(409)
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
        await disconnectDatabase()
      }
    })
    userIds.push(user.id)
    return user
  }

  try {
    const adminA = await createAdmin('Concurrent Admin A')
    const adminB = await createAdmin('Concurrent Admin B')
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
        latitude: 29.3956,
        longitude: 71.6838,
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
        pickupLatitude: 29.3956,
        pickupLongitude: 71.6838,
        dropoffLabel: 'Test drop-off',
        dropoffLatitude: 29.3774,
        dropoffLongitude: 71.6626,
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

    const persisted = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { assignments: true } })
    assert.equal(persisted.status, OrderStatus.ASSIGNED)
    assert.equal(persisted.assignments.filter((assignment) => assignment.status === AssignmentStatus.APPROVED).length, 1)

    const rawDriverSession = generateSessionToken()
    const driverUser = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email: `wrong-role-${randomUUID()}@dispatchiq.test`,
        displayName: 'Wrong Role Driver',
        role: UserRole.DRIVER,
      },
    })
    userIds.push(driverUser.id)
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
    await disconnectDatabase()
  }
})
