import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { parseEnvironment } from '../src/config/env.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, DriverStatus, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

test('parseEnvironment defaults ALLOW_SIMULATION_ENDPOINTS to false', () => {
  const parsed = parseEnvironment({
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://user:pass@localhost:5433/dispatchiq?schema=public',
  })
  assert.equal(parsed.ALLOW_SIMULATION_ENDPOINTS, false)
})

test('transitionOrder rejects simulatedAt earlier than pickup startedAt with 422', async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const adminEmail = `sim-guard-${randomUUID()}@dispatchiq.test`

  const adminUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: adminEmail,
      displayName: 'Simulation Guard Admin',
      role: UserRole.ADMIN,
      passwordHash: await hashPassword(password),
    },
  })

  const driver = await prisma.driver.create({
    data: {
      organizationId: organization.id,
      referenceCode: `SIM-DRV-${randomUUID().slice(0, 8)}`,
      name: 'Simulation Guard Driver',
      vehicleLabel: `SIM-VEH-${randomUUID().slice(0, 8)}`,
      vehicleType: 'motorcycle',
      capacity: 2,
      status: DriverStatus.ON_TRIP,
      isOnDuty: true,
      isActive: true,
    },
  })

  const startedAt = new Date('2026-12-20T10:00:00.000Z')
  const order = await prisma.order.create({
    data: {
      organizationId: organization.id,
      referenceCode: `SIM-ORD-${randomUUID().slice(0, 8)}`,
      customerName: 'Simulation Guard Customer',
      pickupLabel: 'Pickup',
      dropoffLabel: 'Dropoff',
      status: OrderStatus.IN_TRANSIT,
      estimatedDeliveryMinutes: 20,
      assignments: {
        create: {
          organizationId: organization.id,
          driverId: driver.id,
          status: AssignmentStatus.ACTIVE,
          startedAt,
        },
      },
    },
  })

  try {
    const agent = request.agent(app)
    const login = await agent.post('/api/v1/auth/login').send({ email: adminEmail, password }).expect(200)
    const csrfToken: string = login.body.data.csrfToken

    const response = await agent
      .post(`/api/v1/orders/${order.id}/status`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        status: 'delivered',
        version: order.version,
        simulatedAt: '2026-12-20T09:50:00.000Z',
      })
      .expect(422)

    assert.equal(response.body.error.code, 'INVALID_SIMULATED_TIMESTAMP')
  } finally {
    await prisma.session.deleteMany({ where: { userId: adminUser.id } })
    await prisma.deliveryEvent.deleteMany({ where: { orderId: order.id } })
    await prisma.assignment.deleteMany({ where: { orderId: order.id } })
    await prisma.order.deleteMany({ where: { id: order.id } })
    await prisma.driver.deleteMany({ where: { id: driver.id } })
    await prisma.user.deleteMany({ where: { id: adminUser.id } })
    await disconnectDatabase()
  }
})
