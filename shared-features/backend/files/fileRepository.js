import { query } from '../database/db.js'

export async function createFileRecord(data, client = null) {
  const executor = client || { query }
  const sql = `
    INSERT INTO infra_files (
      uploaded_by_user_id,
      original_name,
      stored_name,
      storage_provider,
      storage_key,
      public_url,
      mime_type,
      file_size_bytes,
      checksum_sha256,
      status,
      metadata
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING
      file_id,
      uploaded_by_user_id,
      original_name,
      stored_name,
      storage_provider,
      storage_key,
      public_url,
      mime_type,
      file_size_bytes,
      checksum_sha256,
      status,
      metadata,
      created_at,
      updated_at
  `
  const result = await executor.query(sql, [
    data.uploaded_by_user_id ?? null,
    data.original_name,
    data.stored_name ?? null,
    data.storage_provider || 'LOCAL',
    data.storage_key,
    data.public_url ?? null,
    data.mime_type ?? null,
    data.file_size_bytes ?? null,
    data.checksum_sha256 ?? null,
    data.status || 'ACTIVE',
    data.metadata ? JSON.stringify(data.metadata) : null,
  ])
  return result.rows[0]
}

export async function findFileById(fileId) {
  const result = await query(
    `SELECT
       f.file_id,
       f.uploaded_by_user_id,
       u.email AS uploader_email,
       f.original_name,
       f.stored_name,
       f.storage_provider,
       f.storage_key,
       f.public_url,
       f.mime_type,
       f.file_size_bytes,
       f.checksum_sha256,
       f.status,
       f.metadata,
       f.created_at,
       f.updated_at
     FROM infra_files f
     LEFT JOIN core_users u ON u.user_id = f.uploaded_by_user_id
     WHERE f.file_id = $1`,
    [fileId],
  )
  return result.rows[0] ?? null
}

export async function listFiles({ status = 'ACTIVE', search = '', limit = 20, offset = 0 }) {
  const conditions = []
  const params = []

  if (status && status !== 'ALL') {
    params.push(status)
    conditions.push(`f.status = $${params.length}`)
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`)
    conditions.push(`(f.original_name ILIKE $${params.length} OR f.mime_type ILIKE $${params.length})`)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const countRes = await query(`SELECT COUNT(*)::int AS total FROM infra_files f ${where}`, params)
  const total = countRes.rows[0]?.total ?? 0

  params.push(limit)
  const limitParam = params.length
  params.push(offset)
  const offsetParam = params.length

  const dataRes = await query(
    `SELECT
       f.file_id,
       f.uploaded_by_user_id,
       u.email AS uploader_email,
       f.original_name,
       f.stored_name,
       f.storage_provider,
       f.storage_key,
       f.public_url,
       f.mime_type,
       f.file_size_bytes,
       f.checksum_sha256,
       f.status,
       f.metadata,
       f.created_at,
       f.updated_at
     FROM infra_files f
     LEFT JOIN core_users u ON u.user_id = f.uploaded_by_user_id
     ${where}
     ORDER BY f.created_at DESC
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params,
  )

  return { rows: dataRes.rows, total }
}

export async function updateFileStatus(fileId, status) {
  const result = await query(
    `UPDATE infra_files SET status = $1 WHERE file_id = $2 RETURNING file_id, status, updated_at`,
    [status, fileId],
  )
  return result.rows[0] ?? null
}
