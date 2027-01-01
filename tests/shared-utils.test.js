import test from 'node:test'
import assert from 'node:assert/strict'
import { AppError, mapPgError } from '../shared-features/backend/utils/errors.js'
import { normalizeEmail, isValidEmail } from '../shared-features/backend/utils/email.js'
import { parsePagination, buildPaginationMeta } from '../shared-features/backend/utils/pagination.js'
import { parsePositiveInt, toNullableTrimmedString, checkRequiredFields, escapeHtml } from '../shared-features/backend/utils/validation.js'

test('normalizeEmail trims and lowercases emails', () => {
  assert.equal(normalizeEmail('  Alice.Smith@AUST.EDU  '), 'alice.smith@aust.edu')
  assert.equal(normalizeEmail(null), '')
  assert.equal(normalizeEmail(undefined), '')
})

test('isValidEmail validates normalized emails', () => {
  assert.equal(isValidEmail('member@aust.edu'), true)
  assert.equal(isValidEmail('  USER@example.org '), true)
  assert.equal(isValidEmail('not-an-email'), false)
  assert.equal(isValidEmail(''), false)
})

test('mapPgError maps known PostgreSQL error codes', () => {
  const dup = mapPgError({ code: '23505' })
  assert.ok(dup instanceof AppError)
  assert.equal(dup.status, 409)
  assert.equal(dup.code, 'DUPLICATE_ENTRY')

  assert.equal(mapPgError({ code: '23503' }).status, 409)
  assert.equal(mapPgError({ code: '22P02' }).status, 400)
  assert.equal(mapPgError({ code: '99999' }), null)
})

test('parsePagination and buildPaginationMeta handle bounds safely', () => {
  assert.deepEqual(parsePagination({ page: '2', limit: '50' }), { page: 2, limit: 50, offset: 50 })
  assert.deepEqual(parsePagination({ page: '-1', limit: '999' }), { page: 1, limit: 100, offset: 0 })
  assert.deepEqual(buildPaginationMeta({ page: 2, limit: 20, total: 45 }), {
    page: 2,
    limit: 20,
    total: 45,
    totalPages: 3,
  })
})

test('validation helpers parse ints, trim strings, check required fields, escape HTML', () => {
  assert.equal(parsePositiveInt('42'), 42)
  assert.throws(() => parsePositiveInt('0'), AppError)
  assert.throws(() => parsePositiveInt('abc'), AppError)
  assert.equal(toNullableTrimmedString('  hi  '), 'hi')
  assert.equal(toNullableTrimmedString('   '), null)
  assert.deepEqual(checkRequiredFields({ a: 'ok', b: '  ' }, ['a', 'b', 'c']), [
    'b is required.',
    'c is required.',
  ])
  assert.equal(escapeHtml('<script>"a&b\'</script>'), '&lt;script&gt;&quot;a&amp;b&#39;&lt;/script&gt;')
})
