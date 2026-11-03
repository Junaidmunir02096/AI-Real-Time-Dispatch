import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { disconnectDatabase, prisma } from '../src/database/prisma.js'
import { AutomationMode, AutomationWorkflowKey, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

test('automation API persists policy commands, protects mutations, and deduplicates runs', async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const email = `automation-api-${randomUUID()}@dispatchiq.test`
  const driverEmail = `automation-driver-${randomUUID()}@dispatchiq.test`
  const user = await prisma.user.create({
    data: { organizationId: organization.id, email, displayName: 'Automation API Test Admin', role: UserRole.ADMIN, passwordHash: await hashPassword(password) },
  })
  const driverUser = await prisma.user.create({
    data: { organizationId: organization.id, email: driverEmail, displayName: 'Automation API Test Driver', role: UserRole.DRIVER, passwordHash: await hashPassword(password) },
  })
  const workflow = 'offline_driver_detection'
  const eventKey = `automation-test:${randomUUID()}`

  try {
    const agent = request.agent(app)
    const login = await agent.post('/api/v1/auth/login').send({ email, password }).expect(200)
    const csrfToken = login.body.data.csrfToken as string

    await agent.patch(`/api/v1/automations/${workflow}`).send({ mode: 'recommend', maxRetries: 2, maxPickupEtaMinutes: 30, maxActiveOrders: 4, locationFreshnessSeconds: 180 }).expect(403)
    const updated = await agent.patch(`/api/v1/automations/${workflow}`).set('X-CSRF-Token', csrfToken).send({ mode: 'recommend', maxRetries: 2, maxPickupEtaMinutes: 30, maxActiveOrders: 4, locationFreshnessSeconds: 180 }).expect(200)
    assert.equal(updated.body.data.mode, 'recommend')
    assert.equal(updated.body.data.maxRetries, 2)

    const paused = await agent.post(`/api/v1/automations/${workflow}/pause`).set('X-CSRF-Token', csrfToken).expect(200)
    assert.equal(paused.body.data.isPaused, true)
    const resumed = await agent.post(`/api/v1/automations/${workflow}/resume`).set('X-CSRF-Token', csrfToken).expect(200)
    assert.equal(resumed.body.data.isPaused, false)

    const firstRun = await agent.post('/api/v1/automations/run').set('X-CSRF-Token', csrfToken).send({ workflow, eventKey, triggerReason: 'API idempotency test' }).expect(202)
    const duplicateRun = await agent.post('/api/v1/automations/run').set('X-CSRF-Token', csrfToken).send({ workflow, eventKey, triggerReason: 'Changed reason must not duplicate the run' }).expect(202)
    assert.equal(duplicateRun.body.data.id, firstRun.body.data.id)

    const stopped = await agent.post('/api/v1/automations/emergency-stop').set('X-CSRF-Token', csrfToken).expect(200)
    assert.equal(stopped.body.data.pausedPolicies, 1)
    const stored = await prisma.automationPolicy.findUniqueOrThrow({ where: { organizationId_workflow: { organizationId: organization.id, workflow: AutomationWorkflowKey.OFFLINE_DRIVER_DETECTION } } })
    assert.equal(stored.mode, AutomationMode.RECOMMEND)
    assert.equal(stored.isPaused, true)
    const auditCount = await prisma.auditLog.count({ where: { organizationId: organization.id, actorUserId: user.id, action: { in: ['automation.policy.updated', 'automation.paused', 'automation.resumed', 'automation.run.succeeded', 'automation.emergency_stop'] } } })
    assert.ok(auditCount >= 5)

    const driverAgent = request.agent(app)
    await driverAgent.post('/api/v1/auth/login').send({ email: driverEmail, password }).expect(200)
    await driverAgent.get('/api/v1/automations').expect(403)
  } finally {
    await prisma.automationRun.deleteMany({ where: { organizationId: organization.id, eventKey } })
    await prisma.automationPolicy.deleteMany({ where: { organizationId: organization.id, updatedByUserId: user.id } })
    await prisma.auditLog.deleteMany({ where: { organizationId: organization.id, actorUserId: user.id } })
    await prisma.session.deleteMany({ where: { userId: { in: [user.id, driverUser.id] } } })
    await prisma.user.deleteMany({ where: { id: { in: [user.id, driverUser.id] } } })
    await disconnectDatabase()
  }
})
