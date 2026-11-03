import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { disconnectDatabase, prisma } from '../src/database/prisma.js'
import { Prisma } from '../src/generated/prisma/client.js'
import { UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

test('workspace settings API persists validated settings and enforces role and CSRF controls', async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const email = `settings-api-${randomUUID()}@dispatchiq.test`
  const driverEmail = `settings-driver-${randomUUID()}@dispatchiq.test`
  const user = await prisma.user.create({ data: { organizationId: organization.id, email, displayName: 'Settings API Test Admin', role: UserRole.ADMIN, passwordHash: await hashPassword(password) } })
  const driver = await prisma.user.create({ data: { organizationId: organization.id, email: driverEmail, displayName: 'Settings API Test Driver', role: UserRole.DRIVER, passwordHash: await hashPassword(password) } })
  const original = { name: organization.name, supportEmail: organization.supportEmail, baseCity: organization.baseCity, dispatchPreferences: organization.dispatchPreferences, notificationSettings: organization.notificationSettings }

  try {
    const agent = request.agent(app)
    const login = await agent.post('/api/v1/auth/login').send({ email, password }).expect(200)
    const csrfToken = login.body.data.csrfToken as string
    await agent.put('/api/v1/settings/company').send({ companyName: 'Rejected', supportEmail: 'invalid', baseCity: 'Lahore' }).expect(403)
    await agent.put('/api/v1/settings/company').set('X-CSRF-Token', csrfToken).send({ companyName: 'DispatchIQ Test Workspace', supportEmail: 'settings@dispatchiq.test', baseCity: 'Lahore' }).expect(200)
    await agent.put('/api/v1/settings/dispatch').set('X-CSRF-Token', csrfToken).send({ autoAssign: true, defaultEtaMinutes: 25, maxActiveOrders: 4, serviceArea: 'Lahore' }).expect(200)
    await agent.put('/api/v1/settings/notifications').set('X-CSRF-Token', csrfToken).send({ assignmentAlerts: true, channel: 'email', dailySummary: false, newOrderAlerts: true }).expect(200)
    const settings = await agent.get('/api/v1/settings').expect(200)
    assert.equal(settings.body.data.company.companyName, 'DispatchIQ Test Workspace')
    assert.equal(settings.body.data.dispatch.autoAssign, true)
    assert.equal(settings.body.data.notifications.channel, 'email')

    const driverAgent = request.agent(app)
    await driverAgent.post('/api/v1/auth/login').send({ email: driverEmail, password }).expect(200)
    await driverAgent.get('/api/v1/settings').expect(403)
  } finally {
    await prisma.organization.update({ where: { id: organization.id }, data: { name: original.name, supportEmail: original.supportEmail, baseCity: original.baseCity, dispatchPreferences: original.dispatchPreferences ?? Prisma.JsonNull, notificationSettings: original.notificationSettings ?? Prisma.JsonNull } })
    await prisma.auditLog.deleteMany({ where: { organizationId: organization.id, actorUserId: user.id } })
    await prisma.session.deleteMany({ where: { userId: { in: [user.id, driver.id] } } })
    await prisma.user.deleteMany({ where: { id: { in: [user.id, driver.id] } } })
    await disconnectDatabase()
  }
})
