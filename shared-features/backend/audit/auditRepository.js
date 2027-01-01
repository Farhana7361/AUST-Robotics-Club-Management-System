import { query } from '../database/db.js'

/**
 * Insert a new audit log entry into infra_audit_logs.
 * Supports passing a transaction client for atomic writes.
 */
export async function insertAuditLog(entry, client = null) {
  const executor = client || { query }
  const sql = `
    INSERT INTO infra_audit_logs (
      actor_user_id,
      module_name,
      entity_type,
      entity_id,
      action,
      old_values,
      new_values,
      ip_address,
      user_agent
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING
      audit_log_id,
      actor_user_id,
      module_name,
      entity_type,
      entity_id,
      action,
      old_values,
      new_values,
      ip_address,
      user_agent,
      created_at
  `
  const values = [
    entry.actor_user_id ?? null,
    entry.module_name,
    entry.entity_type,
    entry.entity_id ?? null,
    entry.action,
    entry.old_values ? JSON.stringify(entry.old_values) : null,
    entry.new_values ? JSON.stringify(entry.new_values) : null,
    entry.ip_address ?? null,
    entry.user_agent ?? null,
  ]
  const result = await executor.query(sql, values)
  return result.rows[0]
}

/**
 * Query audit logs with optional filters and pagination.
 */
export async function findAuditLogs({
  moduleName,
  entityType,
  entityId,
  actorUserId,
  action,
  fromDate,
  toDate,
  limit = 20,
  offset = 0,
}) {
  const conditions = []
  const params = []

  if (moduleName) {
    params.push(moduleName)
    conditions.push(`al.module_name = $${params.length}`)
  }
  if (entityType) {
    params.push(entityType)
    conditions.push(`al.entity_type = $${params.length}`)
  }
  if (entityId !== undefined && entityId !== null && entityId !== '') {
    params.push(Number(entityId))
    conditions.push(`al.entity_id = $${params.length}`)
  }
  if (actorUserId !== undefined && actorUserId !== null && actorUserId !== '') {
    params.push(Number(actorUserId))
    conditions.push(`al.actor_user_id = $${params.length}`)
  }
  if (action) {
    params.push(`%${action}%`)
    conditions.push(`al.action ILIKE $${params.length}`)
  }
  if (fromDate) {
    params.push(fromDate)
    conditions.push(`al.created_at >= $${params.length}`)
  }
  if (toDate) {
    params.push(toDate)
    conditions.push(`al.created_at <= $${params.length}`)
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const countSql = `SELECT COUNT(*)::int AS total FROM infra_audit_logs al ${whereClause}`
  const countResult = await query(countSql, params)
  const total = countResult.rows[0]?.total ?? 0

  params.push(limit)
  const limitParam = params.length
  params.push(offset)
  const offsetParam = params.length

  const dataSql = `
    SELECT
      al.audit_log_id,
      al.actor_user_id,
      u.email AS actor_email,
      p.full_name AS actor_name,
      al.module_name,
      al.entity_type,
      al.entity_id,
      al.action,
      al.old_values,
      al.new_values,
      al.ip_address,
      al.user_agent,
      al.created_at
    FROM infra_audit_logs al
    LEFT JOIN core_users u ON u.user_id = al.actor_user_id
    LEFT JOIN core_user_profiles p ON p.user_id = al.actor_user_id
    ${whereClause}
    ORDER BY al.created_at DESC, al.audit_log_id DESC
    LIMIT $${limitParam} OFFSET $${offsetParam}
  `
  const dataResult = await query(dataSql, params)

  return { rows: dataResult.rows, total }
}
