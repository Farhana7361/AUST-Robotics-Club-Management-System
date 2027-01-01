import { useMemo } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'

/**
 * UX-level permission helper derived from the authenticated user's
 * backend-provided roles and permissions. Backend enforcement remains mandatory.
 */
export function usePermission() {
  const { user } = useAuth()

  return useMemo(() => {
    const roles = Array.isArray(user?.roles) ? user.roles : []
    const permissions = Array.isArray(user?.permissions) ? user.permissions : []

    const roleSet = new Set(roles.map((r) => (typeof r === 'string' ? r : r?.role_key)).filter(Boolean))
    const permSet = new Set(
      permissions.map((p) => (typeof p === 'string' ? p : p?.permission_key)).filter(Boolean),
    )

    const isSuperAdmin = roleSet.has('SUPER_ADMIN') || permSet.has('*')

    const hasRole = (roleKey) => isSuperAdmin || roleSet.has(roleKey)
    const hasAnyRole = (roleKeys = []) => isSuperAdmin || roleKeys.some((k) => roleSet.has(k))
    const hasPermission = (permissionKey) => isSuperAdmin || permSet.has(permissionKey)
    const hasAnyPermission = (keys = []) => isSuperAdmin || keys.some((k) => permSet.has(k))
    const hasAllPermissions = (keys = []) => isSuperAdmin || keys.every((k) => permSet.has(k))

    return {
      roles: [...roleSet],
      permissions: [...permSet],
      isSuperAdmin,
      hasRole,
      hasAnyRole,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
    }
  }, [user])
}

export default usePermission
