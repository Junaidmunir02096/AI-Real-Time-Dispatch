import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

test('operational report API enforces role, validates ranges, and exports CSV', async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const email = `report-api-${randomUUID()}@dispatchiq.test`
  const driverEmail = `report-driver-${randomUUID()}@dispatchiq.test`
  const user = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email,
      displayName: 'Report API Test User',
      role: UserRole.ADMIN,
      passwordHash: await hashPassword(password),
    },
  })
  const driverUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: driverEmail,
      displayName: 'Report API Test Driver',
      role: UserRole.DRIVER,
      passwordHash: await hashPassword(password),
    },
  })

  try {
    const agent = request.agent(app)
    await agent.post('/api/v1/auth/login').send({ email, password }).expect(200)

    const report = await agent.get('/api/v1/reports/operational?period=weekly').expect(200)
    assert.equal(report.body.data.window.period, 'weekly')
    assert.equal(typeof report.body.data.summary.totalOrders, 'number')
    assert.ok(Array.isArray(report.body.data.driverPerformance))

    await agent.get('/api/v1/reports/operational?from=2026-04-10&to=2026-04-01').expect(422)

    const exported = await agent.get('/api/v1/reports/operational/export?from=2026-04-01&to=2026-04-30').expect(200)
    assert.match(exported.body.data, /^"reference_code","external_reference","customer_name","status"/)

    const driverAgent = request.agent(app)
    await driverAgent.post('/api/v1/auth/login').send({ email: driverEmail, password }).expect(200)
    await driverAgent.get('/api/v1/reports/operational').expect(403)
  } finally {
    await prisma.session.deleteMany({ where: { userId: user.id } })
    await prisma.session.deleteMany({ where: { userId: driverUser.id } })
    await prisma.user.delete({ where: { id: user.id } })
    await prisma.user.delete({ where: { id: driverUser.id } })
    await disconnectDatabase()
  }
})
