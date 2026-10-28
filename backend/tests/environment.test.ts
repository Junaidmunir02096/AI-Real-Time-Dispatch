import assert from 'node:assert/strict'
import test from 'node:test'
import { parseEnvironment } from '../src/config/env.js'

test('environment parser applies safe development defaults', () => {
  const parsed = parseEnvironment({})

  assert.equal(parsed.NODE_ENV, 'development')
  assert.equal(parsed.PORT, 3000)
  assert.deepEqual(parsed.CORS_ORIGINS, ['http://localhost:5173'])
})

test('environment parser rejects invalid ports and CORS origins', () => {
  assert.throws(
    () => parseEnvironment({ PORT: '70000', CORS_ORIGINS: 'javascript:alert(1)' }),
    /Invalid backend environment configuration/,
  )
})
