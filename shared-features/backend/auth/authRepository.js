import { query } from '../database/db.js'

/**
 * Find a core_user by normalized email (case-insensitive check for safety).
 */
export async function findUserByEmail(email, client = null) {
  const executor = client || { query }
  const sql = `
    SELECT
      u.user_id,
      u.email,
      u.password_hash,
      u.auth_provider,
      u.status,
      u.email_verified_at,
      u.last_login_at,
      u.created_at,
      u.updated_at,
      p.user_profile_id,
      p.full_name,
      p.phone,
      p.gender,
      p.date_of_birth,
      p.photo_file_id,
      p.address_text
    FROM core_users u
    LEFT JOIN core_user_profiles p ON p.user_id = u.user_id
    WHERE LOWER(u.email) = LOWER($1)
    LIMIT 1
  `
  const result = await executor.query(sql, [email])
  return result.rows[0] ?? null
}

/**
 * Find a core_user by ID without exposing password_hash by default.
 */
export async function findUserById(userId, { includePasswordHash = false } = {}, client = null) {
  const executor = client || { query }
  const sql = `
    SELECT
      u.user_id,
      u.email,
      ${includePasswordHash ? 'u.password_hash,' : ''}
      u.auth_provider,
      u.status,
      u.email_verified_at,
      u.last_login_at,
      u.created_at,
      u.updated_at,
      p.user_profile_id,
      p.full_name,
      p.phone,
      p.gender,
      p.date_of_birth,
      p.photo_file_id,
      p.address_text,
      m.member_id,
      m.member_code,
      m.member_name,
      m.status AS member_status
    FROM core_users u
    LEFT JOIN core_user_profiles p ON p.user_id = u.user_id
    LEFT JOIN core_members m ON m.user_id = u.user_id
    WHERE u.user_id = $1
    LIMIT 1
  `
  const result = await executor.query(sql, [userId])
  return result.rows[0] ?? null
}

/**
 * Create a new core_user and associated core_user_profiles row.
 */
export async function createUser({ email, passwordHash, authProvider = 'LOCAL', status = 'ACTIVE' }, client = null) {
  const executor = client || { query }
  const sql = `
    INSERT INTO core_users (email, password_hash, auth_provider, status)
    VALUES ($1, $2, $3, $4)
    RETURNING user_id, email, auth_provider, status, email_verified_at, last_login_at, created_at, updated_at
  `
  const result = await executor.query(sql, [email, passwordHash, authProvider, status])
  return result.rows[0]
}

export async function upsertUserProfile(
  userId,
  { full_name, phone = null, gender = null, date_of_birth = null, photo_file_id = null, address_text = null },
  client = null,
) {
  const executor = client || { query }
  const sql = `
    INSERT INTO core_user_profiles (
      user_id,
      full_name,
      phone,
      gender,
      date_of_birth,
      photo_file_id,
      address_text
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (user_id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      phone = EXCLUDED.phone,
      gender = EXCLUDED.gender,
      date_of_birth = EXCLUDED.date_of_birth,
      photo_file_id = EXCLUDED.photo_file_id,
      address_text = EXCLUDED.address_text
    RETURNING
      user_profile_id,
      user_id,
      full_name,
      phone,
      gender,
      date_of_birth,
      photo_file_id,
      address_text,
      created_at,
      updated_at
  `
  const result = await executor.query(sql, [
    userId,
    full_name,
    phone,
    gender,
    date_of_birth,
    photo_file_id,
    address_text,
  ])
  return result.rows[0]
}

export async function updateLastLogin(userId) {
  await query('UPDATE core_users SET last_login_at = NOW() WHERE user_id = $1', [userId])
}

export async function updatePasswordHash(userId, passwordHash, client = null) {
  const executor = client || { query }
  await executor.query('UPDATE core_users SET password_hash = $1 WHERE user_id = $2', [passwordHash, userId])
}

/**
 * Load active role assignments and flattened effective permissions for a user.
 */
export async function getUserRolesAndPermissions(userId) {
  const rolesSql = `
    SELECT
      ur.user_role_id,
      ur.role_id,
      r.role_key,
      r.role_name,
      r.module_scope,
      ur.scope_module,
      ur.scope_entity_id,
      ur.expires_at,
      ur.status
    FROM core_user_roles ur
    JOIN core_roles r ON r.role_id = ur.role_id
    WHERE ur.user_id = $1
      AND ur.status = 'ACTIVE'
      AND r.status = 'ACTIVE'
      AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
    ORDER BY r.role_key ASC
  `
  const rolesResult = await query(rolesSql, [userId])
  const roles = rolesResult.rows

  const permsSql = `
    SELECT DISTINCT p.permission_key, p.permission_name, p.module_scope
    FROM core_user_roles ur
    JOIN core_roles r ON r.role_id = ur.role_id
    JOIN core_role_permissions rp ON rp.role_id = r.role_id
    JOIN core_permissions p ON p.permission_id = rp.permission_id
    WHERE ur.user_id = $1
      AND ur.status = 'ACTIVE'
      AND r.status = 'ACTIVE'
      AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
    ORDER BY p.permission_key ASC
  `
  const permsResult = await query(permsSql, [userId])

  return {
    roles,
    roleKeys: [...new Set(roles.map((r) => r.role_key))],
    permissions: permsResult.rows.map((p) => p.permission_key),
    permissionDetails: permsResult.rows,
  }
}
