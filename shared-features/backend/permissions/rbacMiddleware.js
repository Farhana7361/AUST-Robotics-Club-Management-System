import { AppError } from '../utils/errors.js'
import {
  isClubAdminUser,
  isSuperAdminUser,
  userPermissionKeys,
  userRoleKeys,
} from './privileges.js'

function isPrivileged(user) {
  return isSuperAdminUser(user) || isClubAdminUser(user)
}

/**
 * Require the authenticated user to hold at least one of the listed role keys.
 * Must be placed after `requireAuth`.
 * @param {string|string[]} roleKeys
 */
export function requireRole(roleKeys) {
  const required = Array.isArray(roleKeys) ? roleKeys : [roleKeys]

  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, null, 'UNAUTHENTICATED'))
    }
    if (isPrivileged(req.user)) return next()

    const userRoles = new Set(userRoleKeys(req.user))
    const matched = required.some((key) => userRoles.has(key))
    if (!matched) {
      return next(
        new AppError(
          `Access denied. Requires one of roles: ${required.join(', ')}.`,
          403,
          null,
          'FORBIDDEN',
        ),
      )
    }
    return next()
  }
}

/**
 * Require the authenticated user to hold ALL listed permission keys.
 * Must be placed after `requireAuth`.
 * @param {string|string[]} permissionKeys
 */
export function requirePermission(permissionKeys) {
  const required = Array.isArray(permissionKeys) ? permissionKeys : [permissionKeys]

  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, null, 'UNAUTHENTICATED'))
    }
    if (isPrivileged(req.user)) return next()

    const userPerms = new Set(userPermissionKeys(req.user))
    const missing = required.filter((key) => !userPerms.has(key))
    if (missing.length > 0) {
      return next(
        new AppError(
          `Access denied. Missing required permission(s): ${missing.join(', ')}.`,
          403,
          { missing },
          'FORBIDDEN',
        ),
      )
    }
    return next()
  }
}

/**
 * Require the authenticated user to hold ANY ONE of the listed permission keys.
 */
export function requireAnyPermission(permissionKeys = []) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, null, 'UNAUTHENTICATED'))
    }
    if (isPrivileged(req.user)) return next()

    const userPerms = new Set(userPermissionKeys(req.user))
    if (!permissionKeys.some((key) => userPerms.has(key))) {
      return next(
        new AppError(
          `Access denied. Requires one of permissions: ${permissionKeys.join(', ')}.`,
          403,
          null,
          'FORBIDDEN',
        ),
      )
    }
    return next()
  }
}
