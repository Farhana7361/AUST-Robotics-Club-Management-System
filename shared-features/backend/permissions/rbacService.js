import { withTransaction } from '../database/db.js'
import { AppError } from '../utils/errors.js'
import { logAudit } from '../audit/auditService.js'
import { parsePositiveInt, toNullableTrimmedString } from '../utils/validation.js'
import * as rbacRepo from './rbacRepository.js'

const VALID_SCOPES = new Set(['GLOBAL', 'EVENT', 'ADMINISTRATION', 'SHARED'])
const VALID_STATUSES = new Set(['ACTIVE', 'INACTIVE', 'REVOKED'])

export async function listRolesWithPermissions() {
  const [roles, permissions] = await Promise.all([
    rbacRepo.listRoles(),
    rbacRepo.listPermissions(),
  ])
  return { roles, permissions }
}

export async function getRoleDetails(roleId) {
  const id = parsePositiveInt(roleId, 'roleId')
  const role = await rbacRepo.findRoleById(id)
  if (!role) throw new AppError('Role not found.', 404)
  const permissions = await rbacRepo.getRolePermissionIds(id)
  return { ...role, permissions }
}

export async function createRole(payload, req = null) {
  const roleKey = toNullableTrimmedString(payload.role_key)?.toUpperCase().replace(/\s+/g, '_')
  const roleName = toNullableTrimmedString(payload.role_name)
  const moduleScope = toNullableTrimmedString(payload.module_scope)?.toUpperCase() || 'GLOBAL'

  if (!roleKey || !roleName) {
    throw new AppError('role_key and role_name are required.', 422)
  }
  if (!VALID_SCOPES.has(moduleScope)) {
    throw new AppError(`module_scope must be one of: ${[...VALID_SCOPES].join(', ')}.`, 422)
  }

  const created = await rbacRepo.createRole({
    role_key: roleKey,
    role_name: roleName,
    module_scope: moduleScope,
    description: toNullableTrimmedString(payload.description),
  })

  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'core_roles',
    entityId: created.role_id,
    action: 'ROLE_CREATE',
    newValues: created,
  })

  return created
}

export async function updateRole(roleId, payload, req = null) {
  const id = parsePositiveInt(roleId, 'roleId')
  const existing = await rbacRepo.findRoleById(id)
  if (!existing) throw new AppError('Role not found.', 404)

  const moduleScope = payload.module_scope ? String(payload.module_scope).trim().toUpperCase() : undefined
  if (moduleScope && !VALID_SCOPES.has(moduleScope)) {
    throw new AppError(`module_scope must be one of: ${[...VALID_SCOPES].join(', ')}.`, 422)
  }
  const status = payload.status ? String(payload.status).trim().toUpperCase() : undefined
  if (status && !['ACTIVE', 'INACTIVE'].includes(status)) {
    throw new AppError('status must be ACTIVE or INACTIVE.', 422)
  }

  const updated = await rbacRepo.updateRole(id, {
    role_name: toNullableTrimmedString(payload.role_name),
    module_scope: moduleScope,
    description: payload.description !== undefined ? toNullableTrimmedString(payload.description) : undefined,
    status,
  })

  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'core_roles',
    entityId: id,
    action: 'ROLE_UPDATE',
    oldValues: existing,
    newValues: updated,
  })

  return updated
}

export async function createPermission(payload, req = null) {
  const permissionKey = toNullableTrimmedString(payload.permission_key)?.toLowerCase()
  const permissionName = toNullableTrimmedString(payload.permission_name)
  const moduleScope = toNullableTrimmedString(payload.module_scope)?.toUpperCase() || 'GLOBAL'

  if (!permissionKey || !permissionName) {
    throw new AppError('permission_key and permission_name are required.', 422)
  }
  if (!VALID_SCOPES.has(moduleScope)) {
    throw new AppError(`module_scope must be one of: ${[...VALID_SCOPES].join(', ')}.`, 422)
  }

  const created = await rbacRepo.createPermission({
    permission_key: permissionKey,
    permission_name: permissionName,
    module_scope: moduleScope,
    description: toNullableTrimmedString(payload.description),
  })

  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'core_permissions',
    entityId: created.permission_id,
    action: 'PERMISSION_CREATE',
    newValues: created,
  })

  return created
}

export async function setRolePermissions(roleId, permissionIds, req = null) {
  const id = parsePositiveInt(roleId, 'roleId')
  const role = await rbacRepo.findRoleById(id)
  if (!role) throw new AppError('Role not found.', 404)

  if (!Array.isArray(permissionIds)) {
    throw new AppError('permission_ids must be an array.', 422)
  }
  const cleanIds = [...new Set(permissionIds.map((pid) => parsePositiveInt(pid, 'permission_id')))]

  const previous = await rbacRepo.getRolePermissionIds(id)

  await withTransaction(async (client) => {
    await rbacRepo.replaceRolePermissions(id, cleanIds, client)
    await logAudit(
      {
        req,
        moduleName: 'SHARED',
        entityType: 'core_role_permissions',
        entityId: id,
        action: 'ROLE_PERMISSIONS_UPDATE',
        oldValues: { permission_ids: previous.map((p) => p.permission_id) },
        newValues: { permission_ids: cleanIds },
      },
      { client },
    )
  })

  return {
    role,
    permissions: await rbacRepo.getRolePermissionIds(id),
  }
}

export async function listAssignments(userId = null) {
  return rbacRepo.listUserRoleAssignments(userId ? parsePositiveInt(userId, 'userId') : null)
}

export async function assignRoleToUser(payload, req = null) {
  const userId = parsePositiveInt(payload.user_id, 'user_id')
  const roleId = parsePositiveInt(payload.role_id, 'role_id')
  const scopeModule = toNullableTrimmedString(payload.scope_module)?.toUpperCase() || null
  const scopeEntityId =
    payload.scope_entity_id !== null && payload.scope_entity_id !== undefined && payload.scope_entity_id !== ''
      ? parsePositiveInt(payload.scope_entity_id, 'scope_entity_id')
      : null
  const expiresAt = toNullableTrimmedString(payload.expires_at)

  const assignment = await withTransaction(async (client) => {
    const duplicate = await rbacRepo.findDuplicateUserRole(
      { user_id: userId, role_id: roleId, scope_module: scopeModule, scope_entity_id: scopeEntityId },
      client,
    )
    if (duplicate) {
      throw new AppError(
        `This user already has this role assignment (status: ${duplicate.status}).`,
        409,
        null,
        'DUPLICATE_ASSIGNMENT',
      )
    }

    const created = await rbacRepo.assignUserRole(
      {
        user_id: userId,
        role_id: roleId,
        scope_module: scopeModule,
        scope_entity_id: scopeEntityId,
        assigned_by_user_id: req?.user?.user_id ?? null,
        expires_at: expiresAt,
      },
      client,
    )

    await logAudit(
      {
        req,
        moduleName: 'SHARED',
        entityType: 'core_user_roles',
        entityId: created.user_role_id,
        action: 'USER_ROLE_ASSIGN',
        newValues: created,
      },
      { client },
    )

    return created
  })

  return assignment
}

export async function revokeOrUpdateAssignment(userRoleId, status, req = null) {
  const id = parsePositiveInt(userRoleId, 'userRoleId')
  const normalized = String(status || '').trim().toUpperCase()
  if (!VALID_STATUSES.has(normalized)) {
    throw new AppError(`status must be one of: ${[...VALID_STATUSES].join(', ')}.`, 422)
  }

  const updated = await rbacRepo.updateUserRoleStatus(id, normalized)
  if (!updated) throw new AppError('Role assignment not found.', 404)

  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'core_user_roles',
    entityId: id,
    action: 'USER_ROLE_STATUS_UPDATE',
    newValues: { status: normalized },
  })

  return updated
}
