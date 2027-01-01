import test from 'node:test'
import assert from 'node:assert/strict'
process.env.DATABASE_URL = 'postgres://localhost/mock'
const { default: pool } = await import('../shared-features/backend/database/db.js')
import { isValidCalendarDate } from '../shared-features/backend/utils/validation.js'
import { validateCreate as validateTerm } from '../administration/backend/validators/panelTermValidator.js'
import {
  validateAssign,
  validateEndMembership,
} from '../administration/backend/validators/membershipValidator.js'
const { updatePanelTerm } = await import('../administration/backend/services/panelTermService.js')
const { updatePosition } = await import('../administration/backend/services/positionService.js')
const { updateTeam } = await import('../administration/backend/services/teamService.js')

test('calendar dates reject rollover and accept leap days', () => {
  assert.equal(isValidCalendarDate('2028-02-29'), true)
  assert.equal(isValidCalendarDate('2027-02-29'), false)
  assert.equal(isValidCalendarDate('2027-04-31'), false)
  assert.equal(isValidCalendarDate('0000-01-01'), false)
  assert.equal(
    validateTerm({ panel_title: 'ZZTEST', start_date: '2027-02-30', end_date: '2027-03-10' }).valid,
    false,
  )
})

test('membership validation rejects invalid dates and non-string notes', () => {
  const membership = { panel_term_id: 1, member_id: 1, position_id: 1, appointed_at: '2027-01-01' }
  assert.equal(validateAssign({ ...membership, appointed_at: '2027-02-30' }).valid, false)
  assert.equal(validateAssign({ ...membership, notes: 123 }).valid, false)
  assert.equal(validateEndMembership({ ended_at: '2027-02-30' }).valid, false)
  assert.equal(validateEndMembership({ ended_at: '2027-02-01', notes: {} }).valid, false)
})

test('partial term updates validate dates against the existing term', async (t) => {
  let queries = 0
  t.mock.method(pool, 'query', async (sql) => {
    queries++
    assert.match(sql, /SELECT/)
    return { rows: [{ panel_term_id: 1, start_date: '2027-01-01', end_date: '2027-12-31' }] }
  })
  await assert.rejects(updatePanelTerm(1, { start_date: '2028-01-01' }), { status: 422 })
  await assert.rejects(updatePanelTerm(1, { end_date: '2026-12-31' }), { status: 422 })
  assert.equal(queries, 2)
})

test('invalid position and team keys return validation errors', async (t) => {
  t.mock.method(pool, 'query', async (sql) => {
    assert.match(sql, /SELECT/)
    return { rows: [{}] }
  })
  await assert.rejects(updatePosition(1, { position_key: 123 }), { status: 422 })
  await assert.rejects(updateTeam(1, { team_key: null }), { status: 422 })
})
