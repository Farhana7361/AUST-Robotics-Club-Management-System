import { query } from '../database/db.js'

export async function listMembers({ search = '', status = '', limit = 20, offset = 0 }) {
  const conditions = []
  const params = []

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`)
    conditions.push(
      `(m.member_name ILIKE $${params.length} OR m.member_code ILIKE $${params.length} OR m.primary_email ILIKE $${params.length})`,
    )
  }
  if (status) {
    params.push(status)
    conditions.push(`m.status = $${params.length}`)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const countRes = await query(`SELECT COUNT(*)::int AS total FROM core_members m ${where}`, params)
  const total = countRes.rows[0]?.total ?? 0

  params.push(limit)
  const limitParam = params.length
  params.push(offset)
  const offsetParam = params.length

  const sql = `
    SELECT
      m.member_id,
      m.user_id,
      u.email AS linked_user_email,
      m.member_code,
      m.member_name,
      m.primary_email,
      m.joined_at,
      m.left_at,
      m.status,
      m.created_at,
      m.updated_at
    FROM core_members m
    LEFT JOIN core_users u ON u.user_id = m.user_id
    ${where}
    ORDER BY m.member_name ASC
    LIMIT $${limitParam} OFFSET $${offsetParam}
  `
  const dataRes = await query(sql, params)
  return { rows: dataRes.rows, total }
}

export async function findMemberById(memberId) {
  const result = await query(
    `SELECT
       m.member_id,
       m.user_id,
       u.email AS linked_user_email,
       m.member_code,
       m.member_name,
       m.primary_email,
       m.joined_at,
       m.left_at,
       m.status,
       m.created_at,
       m.updated_at
     FROM core_members m
     LEFT JOIN core_users u ON u.user_id = m.user_id
     WHERE m.member_id = $1`,
    [memberId],
  )
  return result.rows[0] ?? null
}

export async function createMember(data) {
  const result = await query(
    `INSERT INTO core_members (user_id, member_code, member_name, primary_email, joined_at, left_at, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING member_id`,
    [
      data.user_id ?? null,
      data.member_code,
      data.member_name,
      data.primary_email ?? null,
      data.joined_at ?? null,
      data.left_at ?? null,
      data.status || 'ACTIVE',
    ],
  )
  return findMemberById(result.rows[0].member_id)
}

export async function updateMember(memberId, data) {
  const result = await query(
    `UPDATE core_members
     SET
       user_id = $1,
       member_code = $2,
       member_name = $3,
       primary_email = $4,
       joined_at = $5,
       left_at = $6,
       status = $7
     WHERE member_id = $8
     RETURNING member_id`,
    [
      data.user_id ?? null,
      data.member_code,
      data.member_name,
      data.primary_email ?? null,
      data.joined_at ?? null,
      data.left_at ?? null,
      data.status,
      memberId,
    ],
  )
  if (!result.rowCount) return null
  return findMemberById(result.rows[0].member_id)
}
