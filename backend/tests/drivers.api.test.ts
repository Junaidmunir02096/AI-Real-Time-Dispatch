import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { env } from '../src/config/env.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'
import { generateCsrfToken, generateSessionToken, hashSessionToken } from '../src/security/session-token.js'

test('driver API supports protected CRUD, filters, activation and assigned-order views', async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const email = `driver-api-admin-${randomUUID()}@dispatchiq.test`
  const admin = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email,
      displayName: 'Driver API Test Admin',
      role: UserRole.ADMIN,
      passwordHash: await hashPassword(password),
    },
  })
  let createdDriverId: string | null = null
  let createdDriverUserId: string | null = null
  let driverRoleUserId: string | null = null

  try {
    await request(app).get('/api/v1/drivers').expect(401)

    const agent = request.agent(app)
    const login = await agent.post('/api/v1/auth/login').send({ email, password }).expect(200)
    const csrfToken: string = login.body.data.csrfToken

    const created = await agent
      .post('/api/v1/drivers')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: `api-created-driver-${randomUUID()}@dispatchiq.test`, name: 'API Driver Test', status: 'available', vehicleLabel: `TEST-${randomUUID().slice(0, 8)}`, vehicleType: 'Test Vehicle', capacity: 3 })
      .expect(201)
    createdDriverId = created.body.data.id
    createdDriverUserId = (await prisma.driver.findUniqueOrThrow({ where: { id: created.body.data.id }, select: { userId: true } })).userId
    assert.equal(created.body.data.accountStatus, 'invited')
    assert.equal(typeof created.body.data.invitationToken, 'string')
    assert.equal(created.body.data.status, 'available')
    assert.equal(created.body.data.isActive, true)
    assert.equal(created.body.data.currentLocation, null)

    const listed = await agent.get('/api/v1/drivers?page=1&pageSize=2&status=available&search=API%20Driver&sortBy=name').expect(200)
    assert.equal(listed.body.meta.page, 1)
    assert.ok(listed.body.meta.total >= 1)
    assert.equal(listed.body.data[0].id, createdDriverId)

    const details = await agent.get(`/api/v1/drivers/${createdDriverId}`).expect(200)
    assert.equal(details.body.data.name, 'API Driver Test')

    const updated = await agent
      .patch(`/api/v1/drivers/${createdDriverId}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Updated API Driver', capacity: 4, version: details.body.data.version })
      .expect(200)
    assert.equal(updated.body.data.name, 'Updated API Driver')
    assert.equal(updated.body.data.capacity, 4)

    await agent
      .patch(`/api/v1/drivers/${createdDriverId}`)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Stale Update', version: details.body.data.version })
      .expect(409)

    const deactivated = await agent
      .post(`/api/v1/drivers/${createdDriverId}/deactivate`)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: updated.body.data.version })
      .expect(200)
    assert.equal(deactivated.body.data.status, 'offline')
    assert.equal(deactivated.body.data.isActive, false)

    const activated = await agent
      .post(`/api/v1/drivers/${createdDriverId}/activate`)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: deactivated.body.data.version })
      .expect(200)
    assert.equal(activated.body.data.status, 'available')

    await agent.post('/api/v1/auth/accept-invitation').send({ token: created.body.data.invitationToken, password: 'DriverInvite@123' }).expect(200)
    const driverLogin = await request(app).post('/api/v1/auth/login').send({ email: created.body.data.accountEmail, password: 'DriverInvite@123' }).expect(200)
    assert.equal(driverLogin.body.data.user.role, 'DRIVER')

    const seededAssignedDriver = await prisma.driver.findFirstOrThrow({ where: { organizationId: organization.id, referenceCode: 'DRV-1002' } })
    const assignedOrders = await agent.get(`/api/v1/drivers/${seededAssignedDriver.id}/orders`).expect(200)
    assert.ok(assignedOrders.body.data.some((order: { referenceCode: string }) => order.referenceCode === 'DQ-3479'))

    await agent
      .post(`/api/v1/drivers/${seededAssignedDriver.id}/deactivate`)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: seededAssignedDriver.version })
      .expect(409)

    const rawDriverSession = generateSessionToken()
    const driverUser = await prisma.user.create({
      data: { organizationId: organization.id, email: `api-driver-${randomUUID()}@dispatchiq.test`, displayName: 'API Driver Role', role: UserRole.DRIVER },
    })
    driverRoleUserId = driverUser.id
    await prisma.session.create({
      data: { userId: driverUser.id, tokenHash: hashSessionToken(rawDriverSession), csrfToken: generateCsrfToken(), expiresAt: new Date(Date.now() + 60_000) },
    })
    await request(app).get('/api/v1/drivers').set('Cookie', `${env.SESSION_COOKIE_NAME}=${rawDriverSession}`).expect(403)
  } finally {
    if (createdDriverId) {
      await prisma.auditLog.deleteMany({ where: { entityType: 'driver', entityId: createdDriverId } })
      await prisma.driver.deleteMany({ where: { id: createdDriverId } })
    }
    if (createdDriverUserId) await prisma.user.deleteMany({ where: { id: createdDriverUserId } })
    await prisma.session.deleteMany({ where: { userId: admin.id } })
    await prisma.auditLog.deleteMany({ where: { actorUserId: admin.id } })
    if (driverRoleUserId) await prisma.user.deleteMany({ where: { id: driverRoleUserId } })
    await prisma.user.deleteMany({ where: { id: admin.id } })
    await disconnectDatabase()
  }
})
