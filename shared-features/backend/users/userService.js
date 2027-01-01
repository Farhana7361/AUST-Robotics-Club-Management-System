import { withTransaction } from '../database/db.js'
import { AppError } from '../utils/errors.js'
import { logAudit } from '../audit/auditService.js'
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js'
import { parsePositiveInt } from '../utils/validation.js'
import { hashPassword } from '../auth/password.js'
import * as authRepo from '../auth/authRepository.js'
import { validateRegister } from '../auth/authValidator.js'
import * as userRepo from './userRepository.js'

const ALLOWED_STATUSES = new Set(['ACTIVE', 'INACTIVE', 'SUSPENDED'])

export async function listUsers(queryParams = {}) {
  const { page, limit, offset } = parsePagination(queryParams, { defaultLimit: 20, maxLimit: 100 })
  const status = queryParams.status ? String(queryParams.status).trim().toUpperCase() : ''
  const { rows, total } = await userRepo.listUsers({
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

export async function getUser(userId) {
  const id = parsePositiveInt(userId, 'userId')
  const user = await authRepo.findUserById(id)
  if (!user) throw new AppError('User not found.', 404)
  const access = await authRepo.getUserRolesAndPermissions(id)
  return { ...user, roles: access.roleKeys, roleAssignments: access.roles, permissions: access.permissions }
}

export async function createUserByAdmin(payload, req = null) {
  const { valid, errors, sanitized } = validateRegister(payload)
  if (!valid) throw new AppError('Validation failed.', 422, errors, 'VALIDATION_ERROR')

  const existing = await authRepo.findUserByEmail(sanitized.email)
  if (existing) throw new AppError('An account with that email already exists.', 409)

  const passwordHash = await hashPassword(sanitized.password)

  const created = await withTransaction(async (client) => {
    const user = await authRepo.createUser(
      { email: sanitized.email, passwordHash, authProvider: 'LOCAL', status: 'ACTIVE' },
      client,
    )
    await authRepo.upsertUserProfile(
      user.user_id,
      { full_name: sanitized.full_name, phone: sanitized.phone },
      client,
    )
    await logAudit(
      {
        req,
        moduleName: 'SHARED',
        entityType: 'core_users',
        entityId: user.user_id,
        action: 'USER_CREATE_BY_ADMIN',
        newValues: { email: user.email, full_name: sanitized.full_name },
      },
      { client },
    )
    return user
  })

  return getUser(created.user_id)
}

export async function setUserStatus(userId, status, req = null) {
  const id = parsePositiveInt(userId, 'userId')
  const normalized = String(status || '').trim().toUpperCase()
  if (!ALLOWED_STATUSES.has(normalized)) {
    throw new AppError(`status must be one of: ${[...ALLOWED_STATUSES].join(', ')}.`, 422)
  }

  if (req?.user?.user_id === id && normalized !== 'ACTIVE') {
    throw new AppError('You cannot deactivate or suspend your own account.', 400)
  }

  const existing = await authRepo.findUserById(id)
  if (!existing) throw new AppError('User not found.', 404)

  const updated = await userRepo.updateUserStatus(id, normalized)

  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'core_users',
    entityId: id,
    action: 'USER_STATUS_UPDATE',
    oldValues: { status: existing.status },
    newValues: { status: normalized },
  })

  return updated
}
