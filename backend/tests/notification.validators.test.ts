import assert from 'node:assert/strict'
import test from 'node:test'
import { notificationListQuerySchema, notificationPreferenceBodySchema } from '../src/validators/notification.validators.js'

test('notification filters accept supported types only', () => {
  assert.equal(notificationListQuerySchema.parse({ type: 'driver_offline' }).type, 'driver_offline')
  assert.throws(() => notificationListQuerySchema.parse({ type: 'private_message' }))
})

test('notification preferences require a boolean enabled value', () => {
  assert.deepEqual(notificationPreferenceBodySchema.parse({ type: 'delivery_delay', enabled: false }), { type: 'delivery_delay', enabled: false })
  assert.throws(() => notificationPreferenceBodySchema.parse({ type: 'delivery_delay', enabled: 'false' }))
})
