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

/**
 * Milestone 3 — Task 3
 * Historical Analytics & Injection-Safe CSV Export Verification
 *
 * Verifies all four injection-trigger characters (=, +, -, @) are safely
 * escaped with an apostrophe prefix so spreadsheet applications do not
 * evaluate cell values as formulas.
 */
test('prefixes minus and at-sign injection characters in exports', () => {
  // Minus sign prefix
  assert.match(toCsv(['v'], [['-formula']]), /'-formula/)
  // At-sign prefix (e.g. @SUM used in some spreadsheet engines)
  assert.match(toCsv(['v'], [['@SUM']]), /'@SUM/)
})

test('injection-escaped customer name survives a CSV round-trip', () => {
  // A cell beginning with = should be apostrophe-prefixed and NOT start with =
  const csv = toCsv(['customer_name'], [['=DANGEROUS()']])
  // The value must be apostrophe-prefixed inside the quoted field
  assert.match(csv, /'=DANGEROUS\(\)/)
  // The raw = character must NOT appear immediately after the opening quote
  assert.doesNotMatch(csv, /"=DANGEROUS/)
})

test('null values export as empty quoted fields without injection prefix', () => {
  const csv = toCsv(['value'], [[null]])
  // null → empty string → no apostrophe prefix
  assert.match(csv, /^"value"\r\n""\r\n$/)
})
