import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

test('order and dashboard APIs execute a complete PostgreSQL-backed workflow', async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const email = `order-api-admin-${randomUUID()}@dispatchiq.test`
  const admin = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email,
      displayName: 'Order API Test Admin',
      role: UserRole.ADMIN,
      passwordHash: await hashPassword(password),
    },
  })
  const createdOrderIds: string[] = []
  const testDriver = await prisma.driver.findFirstOrThrow({ where: { organizationId: organization.id, referenceCode: 'DRV-1001' } })

  try {
    const agent = request.agent(app)
    const login = await agent.post('/api/v1/auth/login').send({ email, password }).expect(200)
    const csrfToken: string = login.body.data.csrfToken

    const dashboardBefore = await agent.get('/api/v1/dashboard/overview').expect(200)

    await agent
      .post('/api/v1/orders')
      .set('X-CSRF-Token', csrfToken)
      .send({ customerName: 'Invalid Coordinates', pickup: { label: 'Test Pickup', latitude: 10 }, dropoff: { label: 'Test Drop-off' } })
      .expect(422)

    const created = await agent
      .post('/api/v1/orders')
      .set('X-CSRF-Token', csrfToken)
      .send({
        customerName: 'CRUD Flow Customer',
        pickup: { label: 'Test Pickup Alpha' },
        dropoff: { label: 'Test Drop-off Beta' },
        priority: 'urgent',
        estimatedDeliveryMinutes: 25,
        promisedDeliveryAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
      .expect(201)
    createdOrderIds.push(created.body.data.id)
    assert.equal(created.body.data.status, 'unassigned')

    const listed = await agent.get('/api/v1/orders?search=CRUD%20Flow&status=unassigned&page=1&pageSize=5').expect(200)
    assert.equal(listed.body.data[0].id, created.body.data.id)
    assert.equal(listed.body.meta.total, 1)

    const details = await agent.get(`/api/v1/orders/${created.body.data.id}`).expect(200)
    assert.ok(details.body.data.history.some((event: { type: string }) => event.type === 'order_created'))

    const updated = await agent
      .patch(`/api/v1/orders/${created.body.data.id}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ customerName: 'Updated CRUD Customer', priority: 'high', version: details.body.data.version })
      .expect(200)
    assert.equal(updated.body.data.customerName, 'Updated CRUD Customer')

    await agent
      .patch(`/api/v1/orders/${created.body.data.id}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ customerName: 'Stale Customer', version: details.body.data.version })
      .expect(409)

    await prisma.$transaction([
      prisma.order.update({ where: { id: created.body.data.id }, data: { status: OrderStatus.ASSIGNED } }),
      prisma.assignment.create({
        data: {
          organizationId: organization.id,
          orderId: created.body.data.id,
          driverId: testDriver.id,
          status: AssignmentStatus.APPROVED,
          approvedByUserId: admin.id,
        },
      }),
    ])

    const inTransit = await agent
      .post(`/api/v1/orders/${created.body.data.id}/status`)
      .set('X-CSRF-Token', csrfToken)
      .send({ status: 'in_transit', note: 'Test pickup completed.', version: updated.body.data.version })
      .expect(200)
    assert.equal(inTransit.body.data.status, 'in_transit')

    const delivered = await agent
      .post(`/api/v1/orders/${created.body.data.id}/status`)
      .set('X-CSRF-Token', csrfToken)
      .send({ status: 'delivered', note: 'Test delivery completed.', version: inTransit.body.data.version })
      .expect(200)
    assert.equal(delivered.body.data.status, 'delivered')
    assert.ok(delivered.body.data.history.some((event: { type: string }) => event.type === 'delivered'))

    const dashboardAfter = await agent.get('/api/v1/dashboard/overview').expect(200)
    assert.equal(dashboardAfter.body.data.completedDeliveries, dashboardBefore.body.data.completedDeliveries + 1)
    assert.ok(dashboardAfter.body.data.onTime.evaluatedDeliveries >= 1)
    assert.notEqual(dashboardAfter.body.data.onTime.rate, null)

    const cancellable = await agent
      .post('/api/v1/orders')
      .set('X-CSRF-Token', csrfToken)
      .send({ customerName: 'Cancellation Flow Customer', pickup: { label: 'Test Pickup Gamma' }, dropoff: { label: 'Test Drop-off Delta' }, priority: 'normal' })
      .expect(201)
    createdOrderIds.push(cancellable.body.data.id)

    await agent
      .post(`/api/v1/orders/${cancellable.body.data.id}/status`)
      .set('X-CSRF-Token', csrfToken)
      .send({ status: 'in_transit', version: cancellable.body.data.version })
      .expect(409)

    const cancelled = await agent
      .post(`/api/v1/orders/${cancellable.body.data.id}/cancel`)
      .set('X-CSRF-Token', csrfToken)
      .send({ reason: 'Cancelled by automated API test.', version: cancellable.body.data.version })
      .expect(200)
    assert.equal(cancelled.body.data.status, 'cancelled')
    assert.ok(cancelled.body.data.history.some((event: { type: string }) => event.type === 'cancelled'))

    await agent
      .patch(`/api/v1/orders/${cancellable.body.data.id}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ customerName: 'Should Not Update', version: cancelled.body.data.version })
      .expect(409)

    const mutationAudits = await prisma.auditLog.count({
      where: { actorUserId: admin.id, action: { in: ['order.created', 'order.updated', 'order.status_changed', 'order.cancelled'] } },
    })
    assert.ok(mutationAudits >= 5)
  } finally {
    await prisma.deliveryEvent.deleteMany({ where: { orderId: { in: createdOrderIds } } })
    await prisma.assignment.deleteMany({ where: { orderId: { in: createdOrderIds } } })
    await prisma.dispatchDecision.deleteMany({ where: { orderId: { in: createdOrderIds } } })
    await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } })
    await prisma.driver.update({ where: { id: testDriver.id }, data: { status: testDriver.status, version: testDriver.version } })
    await prisma.session.deleteMany({ where: { userId: admin.id } })
    await prisma.auditLog.deleteMany({ where: { actorUserId: admin.id } })
    await prisma.user.deleteMany({ where: { id: admin.id } })
    await disconnectDatabase()
  }
})
