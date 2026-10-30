import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { disconnectDatabase } from '../src/database/prisma.js'

const app = createApp()

after(async () => {
  await disconnectDatabase()
})

test('GET /api/v1/health returns a successful health response', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .expect(200)
    .expect('content-type', /json/)

  assert.equal(response.body.data.status, 'ok')
  assert.equal(response.body.data.service, 'dispatchiq-api')
  assert.equal(response.body.data.database.status, 'up')
  assert.equal(typeof response.body.data.timestamp, 'string')
  assert.equal(typeof response.body.data.uptimeSeconds, 'number')
  assert.equal(typeof response.body.requestId, 'string')
  assert.equal(response.headers['x-request-id'], response.body.requestId)
})

test('liveness does not require the database', async () => {
  const response = await request(app)
    .get('/api/v1/health/live')
    .expect(200)

  assert.equal(response.body.data.status, 'ok')
  assert.equal(response.body.data.service, 'dispatchiq-api')
  assert.equal(typeof response.body.data.uptimeSeconds, 'number')
})

test('readiness reports database availability', async () => {
  const response = await request(app)
    .get('/api/v1/health/ready')
    .expect(200)

  assert.equal(response.body.data.status, 'ok')
  assert.equal(response.body.data.database.status, 'up')
})

test('health endpoint includes security headers', async () => {
  const response = await request(app).get('/api/v1/health').expect(200)

  assert.equal(response.headers['x-content-type-options'], 'nosniff')
  assert.equal(response.headers['x-powered-by'], undefined)
})

test('configured React development origin is allowed by CORS', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .set('Origin', 'http://localhost:5173')
    .expect(200)

  assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:5173')
  assert.equal(response.headers['access-control-allow-credentials'], 'true')
})

test('unconfigured browser origins receive the standard forbidden response', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .set('Origin', 'https://untrusted.example')
    .expect(403)

  assert.equal(response.body.error.code, 'CORS_ORIGIN_DENIED')
  assert.equal(typeof response.body.requestId, 'string')
})

test('unknown routes use the standard error response', async () => {
  const response = await request(app)
    .get('/api/v1/does-not-exist')
    .expect(404)
    .expect('content-type', /json/)

  assert.equal(response.body.error.code, 'ROUTE_NOT_FOUND')
  assert.equal(typeof response.body.error.message, 'string')
  assert.equal(typeof response.body.requestId, 'string')
})

test('malformed JSON uses the standard error response', async () => {
  const response = await request(app)
    .post('/api/v1/does-not-exist')
    .set('Content-Type', 'application/json')
    .send('{invalid')
    .expect(400)

  assert.equal(response.body.error.code, 'INVALID_JSON')
  assert.equal(typeof response.body.requestId, 'string')
})
