import env from '../../../server/config/env.js'
import { withTransaction } from '../database/db.js'
import { AppError } from '../utils/errors.js'
import { logAudit } from '../audit/auditService.js'
import { hashPassword, signAuthToken, verifyPassword } from './password.js'
import { isClubAdminUser } from '../permissions/privileges.js'
import * as authRepo from './authRepository.js'
import {
  validateLogin,
  validatePasswordChange,
  validateProfileUpdate,
  validateRegister,
} from './authValidator.js'

function formatSafeUser(user, access) {
  const fullName = user.full_name || user.email.split('@')[0]
  const roles = access?.roleKeys ?? []
  const permissions = access?.permissions ?? []
  const admin = isClubAdminUser({ roles, permissions })

  return {
    user_id: user.user_id,
    email: user.email,
    auth_provider: user.auth_provider,
    status: user.status,
    email_verified_at: user.email_verified_at,
    last_login_at: user.last_login_at,
    created_at: user.created_at,
    full_name: fullName,
    fullName,
    admin,
    phone: user.phone ?? null,
    gender: user.gender ?? null,
    date_of_birth: user.date_of_birth ?? null,
    photo_file_id: user.photo_file_id ?? null,
    address_text: user.address_text ?? null,
    member: user.member_id
      ? {
          member_id: user.member_id,
          member_code: user.member_code,
          member_name: user.member_name,
          status: user.member_status,
        }
      : null,
    roles,
    roleAssignments: access?.roles ?? [],
    permissions,
  }
}

export async function getAuthenticatedUser(userId) {
  const user = await authRepo.findUserById(userId)
  if (!user) {
    throw new AppError('User account not found.', 401, null, 'UNAUTHENTICATED')
  }
  if (user.status !== 'ACTIVE') {
    throw new AppError('This account is not active. Please contact an administrator.', 403, null, 'ACCOUNT_INACTIVE')
  }
  const access = await authRepo.getUserRolesAndPermissions(userId)
  return formatSafeUser(user, access)
}

export async function register(payload, req = null) {
  if (!env.auth.allowSelfRegistration) {
    throw new AppError('Self-registration is currently disabled.', 403, null, 'REGISTRATION_DISABLED')
  }

  const { valid, errors, sanitized } = validateRegister(payload)
  if (!valid) {
    throw new AppError('Validation failed.', 422, errors, 'VALIDATION_ERROR')
  }

  const existing = await authRepo.findUserByEmail(sanitized.email)
  if (existing) {
    throw new AppError('An account with that email already exists.', 409, null, 'EMAIL_EXISTS')
  }

  const passwordHash = await hashPassword(sanitized.password)

  const createdUserId = await withTransaction(async (client) => {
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
        actorUserId: user.user_id,
        moduleName: 'SHARED',
        entityType: 'core_users',
        entityId: user.user_id,
        action: 'USER_REGISTER',
        newValues: { email: user.email, full_name: sanitized.full_name, auth_provider: 'LOCAL' },
      },
      { client },
    )
    return user.user_id
  })

  const safeUser = await getAuthenticatedUser(createdUserId)
  const token = signAuthToken({ sub: safeUser.user_id, email: safeUser.email })
  return { user: safeUser, token }
}

export async function login(payload, req = null) {
  const { valid, errors, sanitized } = validateLogin(payload)
  if (!valid) {
    throw new AppError('Validation failed.', 422, errors, 'VALIDATION_ERROR')
  }

  const user = await authRepo.findUserByEmail(sanitized.email)
  const passwordOk = user ? await verifyPassword(sanitized.password, user.password_hash) : false

  if (!user || !passwordOk) {
    throw new AppError('Invalid email or password.', 401, null, 'INVALID_CREDENTIALS')
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError('This account is not active. Please contact an administrator.', 403, null, 'ACCOUNT_INACTIVE')
  }

  await authRepo.updateLastLogin(user.user_id)
  const safeUser = await getAuthenticatedUser(user.user_id)
  const token = signAuthToken({ sub: safeUser.user_id, email: safeUser.email })

  await logAudit({
    req,
    actorUserId: safeUser.user_id,
    moduleName: 'SHARED',
    entityType: 'core_users',
    entityId: safeUser.user_id,
    action: 'USER_LOGIN',
    newValues: { email: safeUser.email },
  })

  return { user: safeUser, token }
}

export async function updateOwnProfile(userId, payload, req = null) {
  const { valid, errors, sanitized } = validateProfileUpdate(payload)
  if (!valid) {
    throw new AppError('Validation failed.', 422, errors, 'VALIDATION_ERROR')
  }

  const before = await authRepo.findUserById(userId)
  if (!before) {
    throw new AppError('User account not found.', 404)
  }

  await authRepo.upsertUserProfile(userId, sanitized)
  const updated = await getAuthenticatedUser(userId)

  await logAudit({
    req,
    actorUserId: userId,
    moduleName: 'SHARED',
    entityType: 'core_user_profiles',
    entityId: before.user_profile_id ?? userId,
    action: 'PROFILE_UPDATE',
    oldValues: {
      full_name: before.full_name,
      phone: before.phone,
      gender: before.gender,
      date_of_birth: before.date_of_birth,
      photo_file_id: before.photo_file_id,
      address_text: before.address_text,
    },
    newValues: sanitized,
  })

  return updated
}

export async function changeOwnPassword(userId, payload, req = null) {
  const { valid, errors, sanitized } = validatePasswordChange(payload)
  if (!valid) {
    throw new AppError('Validation failed.', 422, errors, 'VALIDATION_ERROR')
  }

  const user = await authRepo.findUserById(userId, { includePasswordHash: true })
  if (!user) {
    throw new AppError('User account not found.', 404)
  }

  const matches = await verifyPassword(sanitized.currentPassword, user.password_hash)
  if (!matches) {
    throw new AppError('Current password is incorrect.', 401, null, 'INVALID_CREDENTIALS')
  }

  const nextHash = await hashPassword(sanitized.newPassword)
  await authRepo.updatePasswordHash(userId, nextHash)

  await logAudit({
    req,
    actorUserId: userId,
    moduleName: 'SHARED',
    entityType: 'core_users',
    entityId: userId,
    action: 'PASSWORD_CHANGE',
  })

  return { changed: true }
}
