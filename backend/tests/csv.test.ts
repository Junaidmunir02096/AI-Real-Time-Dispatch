import assert from 'node:assert/strict'
import test from 'node:test'
import { csvEscape, parseCsv, toCsv } from '../src/utils/csv.js'

test('parses quoted CSV values and preserves row numbers', () => {
  const parsed = parseCsv('reference_code,customer_name\nDQ-1,"Example, Customer"\n')
  assert.deepEqual(parsed.rows[0], { line: 2, values: { reference_code: 'DQ-1', customer_name: 'Example, Customer' } })
})

test('rejects unterminated quoted fields', () => {
  assert.throws(() => parseCsv('reference_code\n"DQ-1'))
})

test('prefixes spreadsheet formulas in exports', () => {
  assert.equal(csvEscape('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"')
  assert.match(toCsv(['value'], [['+formula']]), /'\+formula/)
})
