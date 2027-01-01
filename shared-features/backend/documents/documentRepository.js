import { query } from '../database/db.js'

// ── Templates ────────────────────────────────────────────────────────────────

export async function listDocumentTemplates({ moduleScope = '', documentType = '' } = {}) {
  const conditions = []
  const params = []

  if (moduleScope) {
    params.push(moduleScope)
    conditions.push(`module_scope = $${params.length}`)
  }
  if (documentType) {
    params.push(documentType)
    conditions.push(`document_type = $${params.length}`)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const result = await query(
    `SELECT * FROM infra_document_templates ${where} ORDER BY template_key ASC, version_no DESC`,
    params,
  )
  return result.rows
}

export async function findDocumentTemplateById(id) {
  const result = await query(
    'SELECT * FROM infra_document_templates WHERE document_template_id = $1',
    [id],
  )
  return result.rows[0] ?? null
}

export async function findLatestActiveTemplateByKey(templateKey) {
  const result = await query(
    `SELECT * FROM infra_document_templates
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
     FROM infra_document_templates WHERE template_key = $1`,
    [templateKey],
  )
  return result.rows[0].next_version
}

export async function createDocumentTemplate(data) {
  const result = await query(
    `INSERT INTO infra_document_templates (
       template_key, template_name, module_scope, document_type,
       template_file_id, template_html, configuration, version_no, status, created_by_user_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      data.template_key,
      data.template_name,
      data.module_scope,
      data.document_type,
      data.template_file_id ?? null,
      data.template_html ?? null,
      data.configuration ? JSON.stringify(data.configuration) : null,
      data.version_no,
      data.status || 'ACTIVE',
      data.created_by_user_id ?? null,
    ],
  )
  return result.rows[0]
}

// ── Generated Documents ──────────────────────────────────────────────────────

export async function createGeneratedDocument(data, client = null) {
  const executor = client || { query }
  const result = await executor.query(
    `INSERT INTO infra_generated_documents (
       document_template_id, file_id, generated_by_user_id,
       source_module, source_entity_type, source_entity_id,
       document_type, status, metadata, generated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
     RETURNING *`,
    [
      data.document_template_id ?? null,
      data.file_id,
      data.generated_by_user_id ?? null,
      data.source_module,
      data.source_entity_type,
      data.source_entity_id,
      data.document_type,
      data.status || 'GENERATED',
      data.metadata ? JSON.stringify(data.metadata) : null,
    ],
  )
  return result.rows[0]
}

export async function findGeneratedDocumentById(id) {
  const result = await query(
    `SELECT
       gd.*,
       f.original_name AS file_name,
       f.mime_type,
       f.file_size_bytes,
       dt.template_key,
       dt.template_name
     FROM infra_generated_documents gd
     JOIN infra_files f ON f.file_id = gd.file_id
     LEFT JOIN infra_document_templates dt ON dt.document_template_id = gd.document_template_id
     WHERE gd.generated_document_id = $1`,
    [id],
  )
  return result.rows[0] ?? null
}

export async function listGeneratedDocuments({
  sourceModule = '',
  sourceEntityType = '',
  sourceEntityId = '',
  documentType = '',
  limit = 20,
  offset = 0,
}) {
  const conditions = []
  const params = []

  if (sourceModule) {
    params.push(sourceModule)
    conditions.push(`gd.source_module = $${params.length}`)
  }
  if (sourceEntityType) {
    params.push(sourceEntityType)
    conditions.push(`gd.source_entity_type = $${params.length}`)
  }
  if (sourceEntityId !== '' && sourceEntityId !== undefined && sourceEntityId !== null) {
    params.push(Number(sourceEntityId))
    conditions.push(`gd.source_entity_id = $${params.length}`)
  }
  if (documentType) {
    params.push(documentType)
    conditions.push(`gd.document_type = $${params.length}`)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const countRes = await query(`SELECT COUNT(*)::int AS total FROM infra_generated_documents gd ${where}`, params)
  const total = countRes.rows[0]?.total ?? 0

  params.push(limit)
  const limitParam = params.length
  params.push(offset)
  const offsetParam = params.length

  const dataRes = await query(
    `SELECT
       gd.*,
       f.original_name AS file_name,
       f.mime_type,
       f.file_size_bytes,
       dt.template_key,
       dt.template_name
     FROM infra_generated_documents gd
     JOIN infra_files f ON f.file_id = gd.file_id
     LEFT JOIN infra_document_templates dt ON dt.document_template_id = gd.document_template_id
     ${where}
     ORDER BY gd.generated_at DESC
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params,
  )
  return { rows: dataRes.rows, total }
}
