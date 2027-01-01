/**
 * Shared privilege helpers used by both the shared-core RBAC guards and the
 * merged club workflow routes. Handles role/permission entries supplied as
 * either plain strings or objects ({ role_key } / { permission_key }).
 */

export function userRoleKeys(user) {
  if (!Array.isArray(user?.roles)) return []
  return user.roles
    .map((role) => (typeof role === 'string' ? role : role?.role_key))
    .filter(Boolean)
}

export function userPermissionKeys(user) {
  if (!Array.isArray(user?.permissions)) return []
  return user.permissions
    .map((permission) =>
      typeof permission === 'string' ? permission : permission?.permission_key,
    )
    .filter(Boolean)
}

export function isSuperAdminUser(user) {
  if (!user) return false
  return userRoleKeys(user).includes('SUPER_ADMIN') || userPermissionKeys(user).includes('*')
}

/**
 * Club-level administrator access. Includes the legacy club.manage permission
 * (GLOBAL administrator) as well as the shared SUPER_ADMIN / ADMIN roles.
 */
export function isClubAdminUser(user) {
  if (!user) return false
  if (user.admin === true) return true
  if (isSuperAdminUser(user)) return true

  const roles = userRoleKeys(user)
  const permissions = userPermissionKeys(user)
  return (
    roles.includes('ADMIN') ||
    permissions.includes('club.manage') ||
    permissions.includes('*')
  )
}

/**
 * Legacy club workflow "manager" gate. Allows club administrators and users
 * holding any administration-module permission from the shared RBAC seed.
 */
export function canManageAdministration(user) {
  if (!user) return false
  if (isClubAdminUser(user)) return true
  return userPermissionKeys(user).some((permission) => permission.startsWith('admin.'))
}

/**
 * Event Management authoring gate. Allows club administrators, the shared
 * EVENT_MANAGER role, and users holding event-module permissions.
 */
export function canManageEvents(user) {
  if (!user) return false
  if (isClubAdminUser(user)) return true
  if (userRoleKeys(user).includes('EVENT_MANAGER')) return true
  return userPermissionKeys(user).some((permission) => permission.startsWith('event.'))
}
