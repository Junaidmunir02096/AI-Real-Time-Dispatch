import assert from 'node:assert/strict'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'

test('Copilot rejects unauthenticated queries before reading operational data', async () => {
  const response = await request(createApp())
    .post('/api/v1/copilot/query')
    .send({ question: 'Which deliveries are delayed?' })
    .expect(401)

  assert.equal(response.body.error.code, 'AUTHENTICATION_REQUIRED')
})
