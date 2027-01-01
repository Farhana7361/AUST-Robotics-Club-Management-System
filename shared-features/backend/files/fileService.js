import crypto from 'node:crypto'
import path from 'node:path'
import { AppError } from '../utils/errors.js'
import { logAudit } from '../audit/auditService.js'
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js'
import { parsePositiveInt } from '../utils/validation.js'
import { getStorageAdapter } from './storageAdapter.js'
import * as fileRepo from './fileRepository.js'

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'file')).replace(/[^a-zA-Z0-9._-]/g, '_')
  return base.slice(0, 180) || 'file'
}

/**
 * Persist a raw buffer to the active storage adapter and record metadata in infra_files.
 * Reusable by HTTP uploads AND server-side document/certificate generation.
 */
export async function storeBufferAsFile(
  { buffer, originalName, mimeType = 'application/octet-stream', uploadedByUserId = null, folder = 'general', metadata = null },
  { req = null, client = null } = {},
) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new AppError('Invalid file buffer.', 400)
  }

  const safeOriginal = sanitizeFilename(originalName)
  const ext = path.extname(safeOriginal)
  const storedName = `${crypto.randomUUID()}${ext}`
  const datePrefix = new Date().toISOString().slice(0, 10)
  const safeFolder = String(folder).replace(/[^a-zA-Z0-9/_-]/g, '') || 'general'
  const storageKey = `${safeFolder}/${datePrefix}/${storedName}`
  const checksum = crypto.createHash('sha256').update(buffer).digest('hex')

  const adapter = getStorageAdapter()
  const saved = await adapter.save({ storageKey, buffer, mimeType })

  const record = await fileRepo.createFileRecord(
    {
      uploaded_by_user_id: uploadedByUserId ?? req?.user?.user_id ?? null,
      original_name: String(originalName || safeOriginal).slice(0, 255),
      stored_name: storedName,
      storage_provider: adapter.provider,
      storage_key: saved.storageKey,
      public_url: saved.publicUrl,
      mime_type: mimeType,
      file_size_bytes: buffer.length,
      checksum_sha256: checksum,
      status: 'ACTIVE',
      metadata,
    },
    client,
  )

  await logAudit(
    {
      req,
      actorUserId: uploadedByUserId ?? req?.user?.user_id ?? null,
      moduleName: 'SHARED',
      entityType: 'infra_files',
      entityId: record.file_id,
      action: 'FILE_UPLOAD',
      newValues: {
        original_name: record.original_name,
        mime_type: record.mime_type,
        file_size_bytes: record.file_size_bytes,
        storage_provider: record.storage_provider,
      },
    },
    { client },
  )

  return record
}

export async function listFiles(queryParams = {}) {
  const { page, limit, offset } = parsePagination(queryParams, { defaultLimit: 20, maxLimit: 100 })
  const status = queryParams.status ? String(queryParams.status).trim().toUpperCase() : 'ACTIVE'
  const { rows, total } = await fileRepo.listFiles({
    status,
    search: queryParams.search || '',
    limit,
    offset,
  })
  return {
    data: rows,
    pagination: buildPaginationMeta({ page, limit, total }),
  }
}

export async function getFileRecord(fileId) {
  const id = parsePositiveInt(fileId, 'fileId')
  const file = await fileRepo.findFileById(id)
  if (!file) throw new AppError('File not found.', 404)
  return file
}

export async function getFileDownloadStream(fileId) {
  const file = await getFileRecord(fileId)
  if (file.status === 'DELETED') {
    throw new AppError('This file has been deleted.', 410, null, 'FILE_DELETED')
  }
  const adapter = getStorageAdapter(file.storage_provider)
  const stream = await adapter.getStream(file.storage_key)
  return { file, stream }
}

export async function softDeleteFile(fileId, req = null) {
  const id = parsePositiveInt(fileId, 'fileId')
  const existing = await fileRepo.findFileById(id)
  if (!existing) throw new AppError('File not found.', 404)
  if (existing.status === 'DELETED') return existing

  const updated = await fileRepo.updateFileStatus(id, 'DELETED')

  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'infra_files',
    entityId: id,
    action: 'FILE_SOFT_DELETE',
    oldValues: { status: existing.status, original_name: existing.original_name },
    newValues: { status: 'DELETED' },
  })

  return updated
}
