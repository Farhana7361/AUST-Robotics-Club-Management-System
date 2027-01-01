import { query } from '../database/db.js'

export async function listUsers({ search = '', status = '', limit = 20, offset = 0 }) {
  const conditions = []
  const params = []

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`)
    conditions.push(`(u.email ILIKE $${params.length} OR p.full_name ILIKE $${params.length})`)
  }
  if (status) {
    params.push(status)
    conditions.push(`u.status = $${params.length}`)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const countResult = await query(
    `SELECT COUNT(*)::int AS total
     FROM core_users u
     LEFT JOIN core_user_profiles p ON p.user_id = u.user_id
     ${where}`,
    params,
  )
  const total = countResult.rows[0]?.total ?? 0

  params.push(limit)
  const limitParam = params.length
  params.push(offset)
  const offsetParam = params.length

  const dataSql = `
    SELECT
      u.user_id,
      u.email,
      u.auth_provider,
      u.status,
      u.email_verified_at,
      u.last_login_at,
      u.created_at,
      p.full_name,
      p.phone,
      m.member_id,
      m.member_code,
      COALESCE(
        ARRAY_AGG(DISTINCT r.role_key) FILTER (WHERE r.role_key IS NOT NULL AND ur.status = 'ACTIVE'),
        '{}'
      ) AS roles
    FROM core_users u
    LEFT JOIN core_user_profiles p ON p.user_id = u.user_id
    LEFT JOIN core_members m ON m.user_id = u.user_id
    LEFT JOIN core_user_roles ur ON ur.user_id = u.user_id AND ur.status = 'ACTIVE'
    LEFT JOIN core_roles r ON r.role_id = ur.role_id
    ${where}
    GROUP BY u.user_id, p.full_name, p.phone, m.member_id, m.member_code
    ORDER BY u.created_at DESC
    LIMIT $${limitParam} OFFSET $${offsetParam}
  `
  const dataResult = await query(dataSql, params)
  return { rows: dataResult.rows, total }
}

export async function updateUserStatus(userId, status) {
  const result = await query(
    `UPDATE core_users
     SET status = $1
     WHERE user_id = $2
     RETURNING user_id, email, status, updated_at`,
    [status, userId],
  )
  return result.rows[0] ?? null
}
