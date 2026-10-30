import assert from 'node:assert/strict'
import test from 'node:test'
import { reportQuerySchema } from '../src/validators/report.validators.js'

test('report date range rejects an inverted window', () => {
  assert.throws(() => reportQuerySchema.parse({ from: '2026-12-02', to: '2026-12-01' }))
})
