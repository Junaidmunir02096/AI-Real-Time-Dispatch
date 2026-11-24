import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'
import { env } from '../src/config/env.js'

/**
 * Milestone 3 — Task 4
 * Operations Copilot Context & Fallback Verification
 *
 * Verifies:
 *   1. Unauthenticated access → 401 AUTHENTICATION_REQUIRED
 *   2. DRIVER role → 403 (role restriction enforced by requireRoles middleware)
 *   3. No provider credentials configured → 503 COPILOT_UNAVAILABLE
 *   4. Valid admin/dispatcher query with credentials → 200 with answer (skipped when unconfigured)
 *
 * Route: POST /api/v1/copilot/query
 * Middleware: requireAuthentication + requireRoles(ADMIN, DISPATCHER) — from copilot.routes.ts
 */

const TEST_QUESTION = 'Which deliveries are currently at risk of being late?'

test('copilot rejects unauthenticated access with 401', async () => {
  const response = await request(createApp())
    .post('/api/v1/copilot/query')
    .send({ question: TEST_QUESTION })
    .expect(401)

  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
  await disconnectDatabase()
})

test('copilot blocks driver role with 403', async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const driverEmail = `copilot-driver-${randomUUID()}@dispatchiq.test`

  const driverUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: driverEmail,
      displayName: 'Copilot Security Test Driver',
      role: UserRole.DRIVER,
      passwordHash: await hashPassword(password),
    },
  })

  try {
    const driverAgent = request.agent(app)
    await driverAgent.post('/api/v1/auth/login').send({ email: driverEmail, password }).expect(200)

    const response = await driverAgent
      .post('/api/v1/copilot/query')
      .send({ question: TEST_QUESTION })
      .expect(403)

    // 403 should be returned because the DRIVER role is not in [ADMIN, DISPATCHER]
    assert.ok(response.body.error, 'error body should be present on 403')
  } finally {
    await prisma.session.deleteMany({ where: { userId: driverUser.id } })
    await prisma.user.deleteMany({ where: { id: driverUser.id } })
    await disconnectDatabase()
  }
})

test('copilot returns 503 COPILOT_UNAVAILABLE when provider credentials are not configured', async () => {
  // This test relies on the development environment not having COPILOT_PROVIDER_URL set.
  // copilot-provider.ts checks: if (!env.COPILOT_PROVIDER_URL || !env.COPILOT_PROVIDER_API_KEY) → 503
  const providerConfigured = Boolean(env.COPILOT_PROVIDER_URL && env.COPILOT_PROVIDER_API_KEY)

  if (providerConfigured) {
    // If credentials are present, skip — the live query test below covers this case
    console.log('  ⏭  Skipping 503 fallback test: COPILOT_PROVIDER_URL is configured in this environment')
    return
  }

  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const adminEmail = `copilot-admin-${randomUUID()}@dispatchiq.test`

  const adminUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: adminEmail,
      displayName: 'Copilot Security Test Admin',
      role: UserRole.ADMIN,
      passwordHash: await hashPassword(password),
    },
  })

  try {
    const adminAgent = request.agent(app)
    await adminAgent.post('/api/v1/auth/login').send({ email: adminEmail, password }).expect(200)

    // When no provider URL is set, any authenticated ADMIN query must return 503
    const response = await adminAgent
      .post('/api/v1/copilot/query')
      .send({ question: TEST_QUESTION })
      .expect(503)

    assert.equal(
      response.body.error.code,
      'COPILOT_UNAVAILABLE',
      'error code should be COPILOT_UNAVAILABLE when provider is not configured',
    )
    assert.ok(
      typeof response.body.error.message === 'string' && response.body.error.message.length > 0,
      'error message should be a non-empty string',
    )
  } finally {
    await prisma.session.deleteMany({ where: { userId: adminUser.id } })
    await prisma.user.deleteMany({ where: { id: adminUser.id } })
    await disconnectDatabase()
  }
})

test('copilot returns grounded response when provider credentials are configured', { skip: !env.COPILOT_PROVIDER_URL || !env.COPILOT_PROVIDER_API_KEY }, async () => {
  // This test only runs if COPILOT_PROVIDER_URL and COPILOT_PROVIDER_API_KEY are set.
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const dispatcherEmail = `copilot-dispatcher-${randomUUID()}@dispatchiq.test`

  const dispatcherUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: dispatcherEmail,
      displayName: 'Copilot Live Test Dispatcher',
      role: UserRole.DISPATCHER,
      passwordHash: await hashPassword(password),
    },
  })

  try {
    const dispatcherAgent = request.agent(app)
    await dispatcherAgent.post('/api/v1/auth/login').send({ email: dispatcherEmail, password }).expect(200)

    const response = await dispatcherAgent
      .post('/api/v1/copilot/query')
      .send({ question: TEST_QUESTION })
      .expect(200)

    const data = response.body.data
    assert.ok(typeof data.answer === 'string' && data.answer.length > 0, 'answer should be a non-empty string')
    assert.ok(typeof data.intent === 'string', 'intent should be present')
    assert.ok(typeof data.generatedAt === 'string', 'generatedAt should be a timestamp string')
    assert.equal(data.method, 'llm-grounded-read-only-v1', 'method should identify the read-only grounded approach')
    assert.ok(Array.isArray(data.references), 'references should be an array')
    // Confirm write-operation guard: answer must not contain SQL mutation keywords
    assert.doesNotMatch(data.answer, /\b(INSERT|UPDATE|DELETE|DROP|ALTER)\b/i)
  } finally {
    await prisma.session.deleteMany({ where: { userId: dispatcherUser.id } })
    await prisma.user.deleteMany({ where: { id: dispatcherUser.id } })
    await disconnectDatabase()
  }
})
