import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyCopilotQuestion } from '../src/repositories/copilot.repository.js'
import { copilotQuerySchema } from '../src/validators/copilot.validators.js'

test('classifies operational questions into the narrow read-only tool set', () => {
  assert.equal(classifyCopilotQuestion('Which deliveries are late?'), 'delays')
  assert.equal(classifyCopilotQuestion('Summarize active incidents'), 'incidents')
  assert.equal(classifyCopilotQuestion('Why was this driver recommended?'), 'recommendations')
  assert.equal(classifyCopilotQuestion('Which drivers are offline?'), 'drivers')
  assert.equal(classifyCopilotQuestion('Give me an operations summary'), 'summary')
})

test('rejects empty, oversized and non-string Copilot questions', () => {
  assert.equal(copilotQuerySchema.safeParse({ question: '' }).success, false)
  assert.equal(copilotQuerySchema.safeParse({ question: 'a'.repeat(501) }).success, false)
  assert.equal(copilotQuerySchema.safeParse({ question: 42 }).success, false)
  assert.equal(copilotQuerySchema.parse({ question: '  What is delayed? ' }).question, 'What is delayed?')
})
