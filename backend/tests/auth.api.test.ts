import 'dotenv/config'
import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import express from 'express'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { env } from '../src/config/env.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { UserRole } from '../src/generated/prisma/enums.js'
import { errorHandlerMiddleware } from '../src/middleware/error-handler.middleware.js'
import { requireRoles } from '../src/middleware/authentication.middleware.js'
import { requestIdMiddleware } from '../src/middleware/request-id.middleware.js'
import { generateSessionToken, hashSessionToken } from '../src/security/session-token.js'

const app = createApp()
const adminEmail = process.env.SEED_ADMIN_EMAIL
const adminPassword = process.env.SEED_ADMIN_PASSWORD

if (!adminEmail || !adminPassword) {
  throw new Error('Auth tests require SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in the ignored backend/.env file.')
}

const getCookiePair = (response: request.Response) => {
  const header: unknown = response.headers['set-cookie']
  const setCookie = Array.isArray(header) ? header[0] : header
  assert.equal(typeof setCookie, 'string')
  return setCookie.split(';')[0]
}

after(async () => {
  const admin = await prisma.user.findUnique({ where: { email: adminEmail } })
  if (admin) await prisma.session.deleteMany({ where: { userId: admin.id } })
  await disconnectDatabase()
})

test('unauthenticated current-user request is rejected', async () => {
  const response = await request(app).get('/api/v1/auth/me').expect(401)
  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('incorrect credentials are rejected without revealing which field failed', async () => {
  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: adminEmail, password: `${adminPassword}-incorrect` })
    .expect(401)

  assert.equal(response.body.error.code, 'INVALID_CREDENTIALS')
  assert.equal(response.body.error.message, 'The email or password is incorrect.')
})

test('admin login persists across requests and logout requires CSRF then invalidates the session', async () => {
  const agent = request.agent(app)
  const loginResponse = await agent
    .post('/api/v1/auth/login')
    .send({ email: adminEmail, password: adminPassword })
    .expect(200)

  assert.equal(loginResponse.body.data.user.role, UserRole.ADMIN)
  assert.equal(loginResponse.body.data.user.email, adminEmail)
  assert.equal(typeof loginResponse.body.data.csrfToken, 'string')

  const setCookie: unknown = loginResponse.headers['set-cookie']
  const cookieHeader = Array.isArray(setCookie) ? setCookie[0] : setCookie
  assert.equal(typeof cookieHeader, 'string')
  assert.match(cookieHeader, /HttpOnly/i)
  assert.match(cookieHeader, /SameSite=Lax/i)
  assert.doesNotMatch(cookieHeader, /Secure/i)

  const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } })
  assert.notEqual(admin.passwordHash, adminPassword)
  assert.match(admin.passwordHash ?? '', /^\$argon2id\$/)

  const rawCookieToken = getCookiePair(loginResponse).split('=')[1]
  const storedSession = await prisma.session.findUniqueOrThrow({
    where: { tokenHash: hashSessionToken(rawCookieToken) },
  })
  assert.equal(storedSession.userId, admin.id)
  assert.notEqual(storedSession.tokenHash, rawCookieToken)

  const refreshResponse = await agent.get('/api/v1/auth/me').expect(200)
  assert.equal(refreshResponse.body.data.user.id, admin.id)

  await agent.post('/api/v1/auth/logout').expect(403)

  await agent
    .post('/api/v1/auth/logout')
    .set('X-CSRF-Token', loginResponse.body.data.csrfToken)
    .expect(200)

  await agent.get('/api/v1/auth/me').expect(401)
  const revokedSession = await prisma.session.findUniqueOrThrow({ where: { id: storedSession.id } })
  assert.ok(revokedSession.revokedAt)
})

test('successful re-login rotates the session and rejects the previous cookie', async () => {
  const agent = request.agent(app)
  const firstLogin = await agent.post('/api/v1/auth/login').send({ email: adminEmail, password: adminPassword }).expect(200)
  const firstCookie = getCookiePair(firstLogin)

  const secondLogin = await agent.post('/api/v1/auth/login').send({ email: adminEmail, password: adminPassword }).expect(200)
  const secondCookie = getCookiePair(secondLogin)

  assert.notEqual(firstCookie, secondCookie)
  await request(app).get('/api/v1/auth/me').set('Cookie', firstCookie).expect(401)
  await agent.get('/api/v1/auth/me').expect(200)
})

test('expired sessions are rejected and revoked', async () => {
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } })
  const expiredToken = generateSessionToken()
  const expiredSession = await prisma.session.create({
    data: {
      userId: admin.id,
      tokenHash: hashSessionToken(expiredToken),
      csrfToken: generateSessionToken(),
      expiresAt: new Date(Date.now() - 60_000),
    },
  })

  await request(app)
    .get('/api/v1/auth/me')
    .set('Cookie', `${env.SESSION_COOKIE_NAME}=${expiredToken}`)
    .expect(401)

  const revokedSession = await prisma.session.findUniqueOrThrow({ where: { id: expiredSession.id } })
  assert.ok(revokedSession.revokedAt)
})

test('role middleware returns HTTP 403 for an authenticated but unauthorized driver', async () => {
  const roleTestApp = express()
  roleTestApp.use(requestIdMiddleware)
  roleTestApp.get('/admin-only', (request_, _response, next) => {
    request_.auth = {
      sessionId: 'test-session',
      csrfToken: 'test-csrf-token',
      user: {
        id: 'test-driver',
        email: 'driver@dispatchiq.test',
        displayName: 'Test Driver',
        role: UserRole.DRIVER,
        driverId: 'test-driver-record',
        organization: { id: 'test-organization', name: 'Test Organization' },
      },
    }
    next()
  }, requireRoles(UserRole.ADMIN), (_request, response) => response.status(204).end())
  roleTestApp.use(errorHandlerMiddleware)

  const response = await request(roleTestApp).get('/admin-only').expect(403)
  assert.equal(response.body.error.code, 'AUTHORIZATION_DENIED')
})

test('login endpoint is rate limited', async () => {
  let finalStatus = 0
  for (let attempt = 0; attempt <= env.LOGIN_RATE_LIMIT_MAX; attempt += 1) {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'unknown@dispatchiq.test', password: 'incorrect-password' })
    finalStatus = response.status
    if (response.status === 429) break
  }

  assert.equal(finalStatus, 429)
})
