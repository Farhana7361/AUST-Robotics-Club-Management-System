import { withTransaction } from '../database/db.js'
import { AppError } from '../utils/errors.js'
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js'
import { parsePositiveInt, toNullableTrimmedString } from '../utils/validation.js'
import { logAudit } from '../audit/auditService.js'
import { storeBufferAsFile, getFileDownloadStream } from '../files/fileService.js'
import { renderTemplateString } from '../email/emailRenderer.js'
import { generatePdfBuffer } from './pdfGenerator.js'
import * as docRepo from './documentRepository.js'

const VALID_SCOPES = new Set(['GLOBAL', 'SHARED', 'EVENT', 'ADMINISTRATION'])

export async function listTemplates(queryParams = {}) {
  return docRepo.listDocumentTemplates({
    moduleScope: queryParams.module_scope ? String(queryParams.module_scope).trim().toUpperCase() : '',
    documentType: queryParams.document_type ? String(queryParams.document_type).trim().toUpperCase() : '',
  })
}

export async function createTemplate(payload, req = null) {
  const templateKey = toNullableTrimmedString(payload.template_key)?.toUpperCase().replace(/\s+/g, '_')
  const templateName = toNullableTrimmedString(payload.template_name)
  const moduleScope = toNullableTrimmedString(payload.module_scope)?.toUpperCase() || 'SHARED'
  const documentType = toNullableTrimmedString(payload.document_type)?.toUpperCase() || 'CERTIFICATE'

  if (!templateKey || !templateName) {
    throw new AppError('template_key and template_name are required.', 422)
  }
  if (!VALID_SCOPES.has(moduleScope)) {
    throw new AppError(`module_scope must be one of: ${[...VALID_SCOPES].join(', ')}.`, 422)
  }

  const versionNo = await docRepo.getNextTemplateVersion(templateKey)
  const created = await docRepo.createDocumentTemplate({
    template_key: templateKey,
    template_name: templateName,
    module_scope: moduleScope,
    document_type: documentType,
    template_file_id: payload.template_file_id ? parsePositiveInt(payload.template_file_id, 'template_file_id') : null,
    template_html: toNullableTrimmedString(payload.template_html),
    configuration: payload.configuration || null,
    version_no: versionNo,
    status: 'ACTIVE',
    created_by_user_id: req?.user?.user_id ?? null,
  })

  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'infra_document_templates',
    entityId: created.document_template_id,
    action: 'DOCUMENT_TEMPLATE_CREATE',
    newValues: { template_key: created.template_key, version_no: created.version_no },
  })

  return created
}

/**
 * Generate a PDF document, persist it to infra_files, and create an
 * infra_generated_documents record. Reusable by both Event and Administration modules.
 */
export async function generateDocument(payload, { req = null, client = null } = {}) {
  const sourceModule = toNullableTrimmedString(payload.source_module)?.toUpperCase() || 'SHARED'
  const sourceEntityType = toNullableTrimmedString(payload.source_entity_type) || 'GENERIC'
  const sourceEntityId = parsePositiveInt(payload.source_entity_id, 'source_entity_id')
  const documentType = toNullableTrimmedString(payload.document_type)?.toUpperCase() || 'CERTIFICATE'

  let template = null
  if (payload.document_template_id) {
    template = await docRepo.findDocumentTemplateById(
      parsePositiveInt(payload.document_template_id, 'document_template_id'),
    )
    if (!template) throw new AppError('Document template not found.', 404)
  } else if (payload.template_key) {
    template = await docRepo.findLatestActiveTemplateByKey(String(payload.template_key).trim().toUpperCase())
  }

  const variables = payload.variables || {}
  const cfg = template?.configuration || {}

  const title = renderTemplateString(
    payload.title || cfg.title || template?.template_name || 'Certificate of Recognition',
    variables,
  )
  const recipientName = renderTemplateString(payload.recipient_name || variables.recipient_name || '', variables)
  const rawLines = Array.isArray(payload.body_lines)
    ? payload.body_lines
    : Array.isArray(cfg.body_lines)
      ? cfg.body_lines
      : ['For outstanding contribution and dedicated participation in AUST Robotics Club.']
  const bodyLines = rawLines.map((line) => renderTemplateString(line, variables)).filter(Boolean)

  const pdfBuffer = await generatePdfBuffer({
    title,
    subtitle: renderTemplateString(payload.subtitle || cfg.subtitle || 'AUST Robotics Club', variables),
    recipientName,
    bodyLines,
    certificateNumber: payload.certificate_number || variables.certificate_number || '',
    issuedDate: payload.issued_date || variables.issued_date || new Date().toISOString().slice(0, 10),
  })

  const fileName = payload.file_name || `${documentType.toLowerCase()}-${sourceEntityId}.pdf`

  const persist = async (txClient) => {
    const fileRecord = await storeBufferAsFile(
      {
        buffer: pdfBuffer,
        originalName: fileName,
        mimeType: 'application/pdf',
        folder: `documents/${sourceModule.toLowerCase()}`,
        metadata: { source_module: sourceModule, source_entity_type: sourceEntityType, source_entity_id: sourceEntityId },
      },
      { req, client: txClient },
    )

    const generated = await docRepo.createGeneratedDocument(
      {
        document_template_id: template?.document_template_id ?? null,
        file_id: fileRecord.file_id,
        generated_by_user_id: req?.user?.user_id ?? null,
        source_module: sourceModule,
        source_entity_type: sourceEntityType,
        source_entity_id: sourceEntityId,
        document_type: documentType,
        status: 'GENERATED',
        metadata: {
          title,
          recipient_name: recipientName || null,
          certificate_number: payload.certificate_number || null,
        },
      },
      txClient,
    )

    await logAudit(
      {
        req,
        moduleName: 'SHARED',
        entityType: 'infra_generated_documents',
        entityId: generated.generated_document_id,
        action: 'DOCUMENT_GENERATE',
        newValues: {
          source_module: sourceModule,
          source_entity_type: sourceEntityType,
          source_entity_id: sourceEntityId,
          file_id: fileRecord.file_id,
        },
      },
      { client: txClient },
    )

    return {
      ...generated,
      file_name: fileRecord.original_name,
      file_size_bytes: fileRecord.file_size_bytes,
      mime_type: fileRecord.mime_type,
    }
  }

  return client ? persist(client) : withTransaction(persist)
}

export async function listGeneratedDocuments(queryParams = {}) {
  const { page, limit, offset } = parsePagination(queryParams, { defaultLimit: 20, maxLimit: 100 })
  const { rows, total } = await docRepo.listGeneratedDocuments({
    sourceModule: queryParams.source_module ? String(queryParams.source_module).trim().toUpperCase() : '',
    sourceEntityType: queryParams.source_entity_type || '',
    sourceEntityId: queryParams.source_entity_id || '',
    documentType: queryParams.document_type ? String(queryParams.document_type).trim().toUpperCase() : '',
    limit,
    offset,
  })
  return {
    data: rows,
    pagination: buildPaginationMeta({ page, limit, total }),
  }
}

export async function getGeneratedDocumentDownload(generatedDocumentId) {
  const id = parsePositiveInt(generatedDocumentId, 'generatedDocumentId')
  const doc = await docRepo.findGeneratedDocumentById(id)
  if (!doc) throw new AppError('Generated document not found.', 404)
  return getFileDownloadStream(doc.file_id)
}
