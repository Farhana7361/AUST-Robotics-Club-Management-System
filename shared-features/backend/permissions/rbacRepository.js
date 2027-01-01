import { query } from '../database/db.js'

// ── Roles ────────────────────────────────────────────────────────────────────

export async function listRoles() {
  const sql = `
    SELECT
      r.role_id,
      r.role_key,
      r.role_name,
      r.module_scope,
      r.description,
      r.status,
      r.created_at,
      r.updated_at,
      COUNT(DISTINCT rp.permission_id)::int AS permission_count,
      COUNT(DISTINCT CASE WHEN ur.status = 'ACTIVE' THEN ur.user_id END)::int AS user_count
    FROM core_roles r
    LEFT JOIN core_role_permissions rp ON rp.role_id = r.role_id
    LEFT JOIN core_user_roles ur ON ur.role_id = r.role_id
    GROUP BY r.role_id
    ORDER BY r.module_scope ASC, r.role_key ASC
  `
  const result = await query(sql)
  return result.rows
}

export async function findRoleById(roleId) {
  const sql = `
    SELECT role_id, role_key, role_name, module_scope, description, status, created_at, updated_at
    FROM core_roles
    WHERE role_id = $1
  `
  const result = await query(sql, [roleId])
  return result.rows[0] ?? null
}

export async function createRole({ role_key, role_name, module_scope = 'GLOBAL', description = null }) {
  const sql = `
    INSERT INTO core_roles (role_key, role_name, module_scope, description, status)
    VALUES ($1, $2, $3, $4, 'ACTIVE')
    RETURNING role_id, role_key, role_name, module_scope, description, status, created_at, updated_at
  `
  const result = await query(sql, [role_key, role_name, module_scope, description])
  return result.rows[0]
}

export async function updateRole(roleId, { role_name, module_scope, description, status }) {
  const sql = `
    UPDATE core_roles
    SET
      role_name = COALESCE($1, role_name),
      module_scope = COALESCE($2, module_scope),
      description = COALESCE($3, description),
      status = COALESCE($4, status)
    WHERE role_id = $5
    RETURNING role_id, role_key, role_name, module_scope, description, status, created_at, updated_at
  `
  const result = await query(sql, [role_name ?? null, module_scope ?? null, description ?? null, status ?? null, roleId])
  return result.rows[0] ?? null
}

// ── Permissions ──────────────────────────────────────────────────────────────

export async function listPermissions() {
  const sql = `
    SELECT permission_id, permission_key, permission_name, module_scope, description, created_at, updated_at
    FROM core_permissions
    ORDER BY module_scope ASC, permission_key ASC
  `
  const result = await query(sql)
  return result.rows
}

export async function createPermission({ permission_key, permission_name, module_scope = 'GLOBAL', description = null }) {
  const sql = `
    INSERT INTO core_permissions (permission_key, permission_name, module_scope, description)
    VALUES ($1, $2, $3, $4)
    RETURNING permission_id, permission_key, permission_name, module_scope, description, created_at, updated_at
  `
  const result = await query(sql, [permission_key, permission_name, module_scope, description])
  return result.rows[0]
}

export async function getRolePermissionIds(roleId) {
  const sql = `
    SELECT p.permission_id, p.permission_key, p.permission_name, p.module_scope
    FROM core_role_permissions rp
    JOIN core_permissions p ON p.permission_id = rp.permission_id
    WHERE rp.role_id = $1
    ORDER BY p.permission_key ASC
  `
  const result = await query(sql, [roleId])
  return result.rows
}

export async function replaceRolePermissions(roleId, permissionIds, client) {
  await client.query('DELETE FROM core_role_permissions WHERE role_id = $1', [roleId])
  for (const permId of permissionIds) {
    await client.query(
      `INSERT INTO core_role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [roleId, permId],
    )
  }
}

// ── User Role Assignments ────────────────────────────────────────────────────

export async function listUserRoleAssignments(userId = null) {
  const params = []
  let where = ''
  if (userId) {
    params.push(userId)
    where = 'WHERE ur.user_id = $1'
  }
  const sql = `
    SELECT
      ur.user_role_id,
      ur.user_id,
      u.email AS user_email,
      p.full_name AS user_name,
      ur.role_id,
      r.role_key,
      r.role_name,
      r.module_scope,
      ur.scope_module,
      ur.scope_entity_id,
      ur.assigned_by_user_id,
      ur.assigned_at,
      ur.expires_at,
      ur.status
    FROM core_user_roles ur
    JOIN core_users u ON u.user_id = ur.user_id
    LEFT JOIN core_user_profiles p ON p.user_id = ur.user_id
    JOIN core_roles r ON r.role_id = ur.role_id
    ${where}
    ORDER BY ur.assigned_at DESC
  `
  const result = await query(sql, params)
  return result.rows
}

/**
 * Duplicate check that treats NULL scope_module / scope_entity_id as equal,
 * compensating for PostgreSQL's default NULL-distinct UNIQUE constraint behavior.
 */
export async function findDuplicateUserRole(
  { user_id, role_id, scope_module = null, scope_entity_id = null },
  client = null,
) {
  const executor = client || { query }
  const sql = `
    SELECT user_role_id, status
    FROM core_user_roles
    WHERE user_id = $1
      AND role_id = $2
      AND scope_module IS NOT DISTINCT FROM $3
      AND scope_entity_id IS NOT DISTINCT FROM $4
    LIMIT 1
  `
  const result = await executor.query(sql, [user_id, role_id, scope_module, scope_entity_id])
  return result.rows[0] ?? null
}

export async function assignUserRole(
  { user_id, role_id, scope_module = null, scope_entity_id = null, assigned_by_user_id = null, expires_at = null },
  client = null,
) {
  const executor = client || { query }
  const sql = `
    INSERT INTO core_user_roles (
      user_id,
      role_id,
      scope_module,
      scope_entity_id,
      assigned_by_user_id,
      expires_at,
      status
    )
    VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
    RETURNING user_role_id, user_id, role_id, scope_module, scope_entity_id, assigned_by_user_id, assigned_at, expires_at, status
  `
  const result = await executor.query(sql, [
    user_id,
    role_id,
    scope_module,
    scope_entity_id,
    assigned_by_user_id,
    expires_at,
  ])
  return result.rows[0]
}

export async function updateUserRoleStatus(userRoleId, status) {
  const sql = `
    UPDATE core_user_roles
    SET status = $1
    WHERE user_role_id = $2
    RETURNING user_role_id, user_id, role_id, scope_module, scope_entity_id, status
  `
  const result = await query(sql, [status, userRoleId])
  return result.rows[0] ?? null
}
