import assert from 'node:assert/strict'
import test from 'node:test'
import { parseEnvironment } from '../src/config/env.js'

test('environment parser applies safe development defaults', () => {
  const parsed = parseEnvironment({ DATABASE_URL: 'postgresql://user:password@localhost:5433/database' })

  assert.equal(parsed.NODE_ENV, 'development')
  assert.equal(parsed.PORT, 3000)
  assert.equal(parsed.TRUST_PROXY, false)
  assert.deepEqual(parsed.CORS_ORIGINS, ['http://localhost:5173'])
})

test('environment parser rejects invalid ports and CORS origins', () => {
  assert.throws(
    () => parseEnvironment({ PORT: '70000', CORS_ORIGINS: 'javascript:alert(1)', DATABASE_URL: 'not-a-postgres-url' }),
    /Invalid backend environment configuration/,
  )
})

test('environment parser requires a PostgreSQL connection URL', () => {
  assert.throws(() => parseEnvironment({}), /DATABASE_URL/)
  assert.throws(() => parseEnvironment({ DATABASE_URL: 'https://example.test/database' }), /DATABASE_URL/)
})

test('production environment requires HTTPS browser origins', () => {
  assert.throws(
    () => parseEnvironment({
      NODE_ENV: 'production',
      CORS_ORIGINS: 'http://localhost:5173',
      DATABASE_URL: 'postgresql://dispatchiq:password@example.test/dispatchiq',
    }),
    /Production CORS_ORIGINS must contain HTTPS origins only/,
  )
})
