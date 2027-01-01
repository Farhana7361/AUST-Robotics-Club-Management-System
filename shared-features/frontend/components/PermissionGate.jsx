import { ShieldOff } from 'lucide-react'
import { usePermission } from '../hooks/usePermission.js'

/**
 * UX-level permission gate. Never rely on this as a security boundary;
 * backend APIs independently enforce auth and permissions.
 */
function PermissionGate({
  permission,
  anyPermissions,
  role,
  anyRoles,
  fallback = null,
  showDeniedState = false,
  deniedTitle = 'Permission required',
  deniedMessage = 'You do not have permission to access this section.',
  children,
}) {
  const { hasPermission, hasAnyPermission, hasRole, hasAnyRole } = usePermission()

  let allowed = true
  if (permission && !hasPermission(permission)) allowed = false
  if (allowed && anyPermissions?.length && !hasAnyPermission(anyPermissions)) allowed = false
  if (allowed && role && !hasRole(role)) allowed = false
  if (allowed && anyRoles?.length && !hasAnyRole(anyRoles)) allowed = false

  if (allowed) return children

  if (showDeniedState) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center rounded-md border border-warning/35 bg-warning/5 px-6 py-10 text-center"
      >
        <div className="mb-3 grid size-11 place-items-center rounded-full border border-warning/30 bg-warning/10 text-warning">
          <ShieldOff size={20} strokeWidth={1.7} aria-hidden="true" />
        </div>
        <h3 className="text-base font-medium text-ink">{deniedTitle}</h3>
        <p className="mt-1.5 max-w-md text-sm text-muted">{deniedMessage}</p>
      </div>
    )
  }

  return fallback
}

export default PermissionGate
