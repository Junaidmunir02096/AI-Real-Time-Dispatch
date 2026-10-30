import assert from 'node:assert/strict'
import test from 'node:test'
import { deliveryFailureBodySchema, deliveryProofBodySchema } from '../src/validators/delivery.validators.js'

test('delivery proof validation requires a recipient and bounds notes', () => {
  assert.equal(deliveryProofBodySchema.safeParse({ recipientName: 'Recipient' }).success, true)
  assert.equal(deliveryProofBodySchema.safeParse({ recipientName: 'R', notes: 'short' }).success, false)
  assert.equal(deliveryProofBodySchema.safeParse({ recipientName: 'Recipient', notes: 'x'.repeat(1001) }).success, false)
})

test('delivery evidence accepts only declared image media types and controlled failures', () => {
  assert.equal(deliveryProofBodySchema.safeParse({
    recipientName: 'Recipient',
    photo: { contentType: 'application/pdf', data: 'AAAA', fileName: 'proof.pdf' },
  }).success, false)
  assert.equal(deliveryFailureBodySchema.safeParse({ reason: 'recipient_unavailable' }).success, true)
  assert.equal(deliveryFailureBodySchema.safeParse({ reason: 'unknown_reason' }).success, false)
})
