import { insertAuditLog, findAuditLogs } from './auditRepository.js'
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js'

const SENSITIVE_KEYS = new Set([
  'password',
  'password_hash',
  'currentPassword',
  'newPassword',
  'token',
  'jwt',
  'secret',
])

function redactSensitive(value) {
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(redactSensitive)
  const copy = {}
  for (const [k, v] of Object.entries(value)) {
    copy[k] = SENSITIVE_KEYS.has(k) ? '[REDACTED]' : redactSensitive(v)
  }
  return copy
}

/**
 * Record an audit log entry.
 * Automatically redacts sensitive fields (password hashes, tokens, etc.).
 * When `swallowErrors` is true (default), audit failure logs a warning without
 * breaking the primary business action.
 */
export async function logAudit(
  {
    req = null,
    actorUserId = null,
    moduleName,
    entityType,
    entityId = null,
    action,
    oldValues = null,
    newValues = null,
    ipAddress = null,
    userAgent = null,
  },
  { client = null, swallowErrors = true } = {},
) {
  const payload = {
    actor_user_id: actorUserId ?? req?.user?.user_id ?? null,
    module_name: String(moduleName || 'SHARED').slice(0, 30),
    entity_type: String(entityType || 'UNKNOWN').slice(0, 100),
    entity_id: entityId !== null && entityId !== undefined ? Number(entityId) || null : null,
    action: String(action || 'ACTION').slice(0, 100),
    old_values: redactSensitive(oldValues),
    new_values: redactSensitive(newValues),
    ip_address: ipAddress ?? req?.context?.ipAddress ?? null,
    user_agent: userAgent ?? req?.context?.userAgent ?? null,
  }

  try {
    return await insertAuditLog(payload, client)
  } catch (err) {
    if (!swallowErrors) throw err
    console.warn('[audit] Failed to write audit log:', err?.message || err)
    return null
  }
}

export async function listAuditLogs(queryParams = {}) {
  const { page, limit, offset } = parsePagination(queryParams, { defaultLimit: 25, maxLimit: 100 })
  const { rows, total } = await findAuditLogs({
    moduleName: queryParams.module_name || undefined,
    entityType: queryParams.entity_type || undefined,
    entityId: queryParams.entity_id || undefined,
    actorUserId: queryParams.actor_user_id || undefined,
    action: queryParams.action || undefined,
    fromDate: queryParams.from_date || undefined,
    toDate: queryParams.to_date || undefined,
    limit,
    offset,
  })

  return {
    data: rows,
    pagination: buildPaginationMeta({ page, limit, total }),
  }
}
