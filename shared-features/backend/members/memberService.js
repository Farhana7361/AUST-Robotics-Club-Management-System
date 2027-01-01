import { AppError } from '../utils/errors.js'
import { isValidEmail, normalizeEmail } from '../utils/email.js'
import { logAudit } from '../audit/auditService.js'
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js'
import { parsePositiveInt, toNullableTrimmedString } from '../utils/validation.js'
import * as memberRepo from './memberRepository.js'

const VALID_STATUSES = new Set(['ACTIVE', 'ALUMNI', 'INACTIVE', 'LEFT'])

function validateMemberPayload(payload, existing = null) {
  const errors = []
  const memberCode = toNullableTrimmedString(payload.member_code ?? existing?.member_code)
  const memberName = toNullableTrimmedString(payload.member_name ?? existing?.member_name)
  const rawEmail = payload.primary_email !== undefined ? payload.primary_email : existing?.primary_email
  const primaryEmail = rawEmail ? normalizeEmail(rawEmail) : null
  const status = String(payload.status ?? existing?.status ?? 'ACTIVE').trim().toUpperCase()

  if (!memberCode) errors.push('member_code is required.')
  if (!memberName) errors.push('member_name is required.')
  if (primaryEmail && !isValidEmail(primaryEmail)) errors.push('primary_email must be a valid email address.')
  if (!VALID_STATUSES.has(status)) {
    errors.push(`status must be one of: ${[...VALID_STATUSES].join(', ')}.`)
  }

  let userId = payload.user_id !== undefined ? payload.user_id : existing?.user_id
  if (userId === '' || userId === undefined || userId === null) {
    userId = null
  } else {
    userId = Number(userId)
    if (!Number.isInteger(userId) || userId <= 0) errors.push('user_id must be a positive integer.')
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      user_id: userId,
      member_code: memberCode,
      member_name: memberName,
      primary_email: primaryEmail,
      joined_at: toNullableTrimmedString(payload.joined_at ?? existing?.joined_at),
      left_at: toNullableTrimmedString(payload.left_at ?? existing?.left_at),
      status,
    },
  }
}

export async function listMembers(queryParams = {}) {
  const { page, limit, offset } = parsePagination(queryParams, { defaultLimit: 20, maxLimit: 100 })
  const status = queryParams.status ? String(queryParams.status).trim().toUpperCase() : ''
  const { rows, total } = await memberRepo.listMembers({
    search: queryParams.search || '',
    status,
    limit,
    offset,
  })
  return {
    data: rows,
    pagination: buildPaginationMeta({ page, limit, total }),
  }
}

export async function getMember(memberId) {
  const member = await memberRepo.findMemberById(parsePositiveInt(memberId, 'memberId'))
  if (!member) throw new AppError('Official member record not found.', 404)
  return member
}

export async function createMember(payload, req = null) {
  const { valid, errors, sanitized } = validateMemberPayload(payload)
  if (!valid) throw new AppError('Validation failed.', 422, errors, 'VALIDATION_ERROR')

  const created = await memberRepo.createMember(sanitized)
  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'core_members',
    entityId: created.member_id,
    action: 'MEMBER_CREATE',
    newValues: created,
  })
  return created
}

export async function updateMember(memberId, payload, req = null) {
  const id = parsePositiveInt(memberId, 'memberId')
  const existing = await memberRepo.findMemberById(id)
  if (!existing) throw new AppError('Official member record not found.', 404)

  const { valid, errors, sanitized } = validateMemberPayload(payload, existing)
  if (!valid) throw new AppError('Validation failed.', 422, errors, 'VALIDATION_ERROR')

  const updated = await memberRepo.updateMember(id, sanitized)
  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'core_members',
    entityId: id,
    action: 'MEMBER_UPDATE',
    oldValues: existing,
    newValues: updated,
  })
  return updated
}
