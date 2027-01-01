import { query } from '../database/db.js'

// ── Templates ────────────────────────────────────────────────────────────────

export async function listTemplates({ moduleScope = '' } = {}) {
  const params = []
  let where = ''
  if (moduleScope) {
    params.push(moduleScope)
    where = 'WHERE module_scope = $1'
  }
  const result = await query(
    `SELECT * FROM infra_email_templates ${where} ORDER BY template_key ASC, version_no DESC`,
    params,
  )
  return result.rows
}

export async function findTemplateById(templateId) {
  const result = await query('SELECT * FROM infra_email_templates WHERE template_id = $1', [templateId])
  return result.rows[0] ?? null
}

export async function findLatestActiveTemplateByKey(templateKey) {
  const result = await query(
    `SELECT * FROM infra_email_templates
     WHERE template_key = $1 AND status = 'ACTIVE'
     ORDER BY version_no DESC
     LIMIT 1`,
    [templateKey],
  )
  return result.rows[0] ?? null
}

export async function getNextTemplateVersion(templateKey) {
  const result = await query(
    `SELECT COALESCE(MAX(version_no), 0)::int + 1 AS next_version
     FROM infra_email_templates WHERE template_key = $1`,
    [templateKey],
  )
  return result.rows[0].next_version
}

export async function createTemplate(data) {
  const result = await query(
    `INSERT INTO infra_email_templates (
       template_key, name, module_scope, subject_template, body_html, body_text,
       variables_schema, version_no, status, created_by_user_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      data.template_key,
      data.name,
      data.module_scope,
      data.subject_template,
      data.body_html ?? null,
      data.body_text ?? null,
      data.variables_schema ? JSON.stringify(data.variables_schema) : null,
      data.version_no,
      data.status || 'ACTIVE',
      data.created_by_user_id ?? null,
    ],
  )
  return result.rows[0]
}

// ── Messages ─────────────────────────────────────────────────────────────────

export async function createMessage(data, client = null) {
  const executor = client || { query }
  const result = await executor.query(
    `INSERT INTO infra_email_messages (
       template_id, recipient_user_id, to_email, cc_json, bcc_json,
       subject, body_html, body_text, source_module, source_entity_type,
       source_entity_id, status, queued_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'QUEUED', NOW())
     RETURNING *`,
    [
      data.template_id ?? null,
      data.recipient_user_id ?? null,
      data.to_email,
      data.cc_json ? JSON.stringify(data.cc_json) : null,
      data.bcc_json ? JSON.stringify(data.bcc_json) : null,
      data.subject,
      data.body_html ?? null,
      data.body_text ?? null,
      data.source_module || 'SHARED',
      data.source_entity_type ?? null,
      data.source_entity_id ?? null,
    ],
  )
  return result.rows[0]
}

export async function findMessageById(messageId) {
  const result = await query('SELECT * FROM infra_email_messages WHERE message_id = $1', [messageId])
  return result.rows[0] ?? null
}

export async function listMessages({ status = '', sourceModule = '', limit = 20, offset = 0 }) {
  const conditions = []
  const params = []

  if (status) {
    params.push(status)
    conditions.push(`m.status = $${params.length}`)
  }
  if (sourceModule) {
    params.push(sourceModule)
    conditions.push(`m.source_module = $${params.length}`)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const countRes = await query(`SELECT COUNT(*)::int AS total FROM infra_email_messages m ${where}`, params)
  const total = countRes.rows[0]?.total ?? 0

  params.push(limit)
  const limitParam = params.length
  params.push(offset)
  const offsetParam = params.length

  const dataRes = await query(
    `SELECT
       m.*,
       COUNT(a.delivery_attempt_id)::int AS attempt_count
     FROM infra_email_messages m
     LEFT JOIN infra_email_delivery_attempts a ON a.message_id = m.message_id
     ${where}
     GROUP BY m.message_id
     ORDER BY m.created_at DESC
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params,
  )
  return { rows: dataRes.rows, total }
}

export async function updateMessageStatus(messageId, { status, sentAt = false, failedAt = false, lastError = null }) {
  const sets = ['status = $1', 'last_error = $2']
  if (sentAt) sets.push('sent_at = NOW()')
  if (failedAt) sets.push('failed_at = NOW()')
  const result = await query(
    `UPDATE infra_email_messages SET ${sets.join(', ')} WHERE message_id = $3 RETURNING *`,
    [status, lastError, messageId],
  )
  return result.rows[0] ?? null
}

// ── Delivery Attempts ────────────────────────────────────────────────────────

export async function getNextAttemptNumber(messageId) {
  const result = await query(
    `SELECT COALESCE(MAX(attempt_no), 0)::int + 1 AS next_attempt
     FROM infra_email_delivery_attempts WHERE message_id = $1`,
    [messageId],
  )
  return result.rows[0].next_attempt
}

export async function recordDeliveryAttempt({
  message_id,
  attempt_no,
  provider,
  provider_message_id = null,
  status,
  error_message = null,
}) {
  const result = await query(
    `INSERT INTO infra_email_delivery_attempts (
       message_id, attempt_no, provider, provider_message_id, status, error_message
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [message_id, attempt_no, provider, provider_message_id, status, error_message],
  )
  return result.rows[0]
}

export async function listAttemptsByMessage(messageId) {
  const result = await query(
    `SELECT * FROM infra_email_delivery_attempts
     WHERE message_id = $1
     ORDER BY attempt_no DESC`,
    [messageId],
  )
  return result.rows
}
