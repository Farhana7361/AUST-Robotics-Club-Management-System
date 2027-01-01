import env from '../../../server/config/env.js'
import { AppError } from '../utils/errors.js'
import { isValidEmail, normalizeEmail } from '../utils/email.js'
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js'
import { parsePositiveInt, toNullableTrimmedString } from '../utils/validation.js'
import { logAudit } from '../audit/auditService.js'
import { renderTemplateString } from './emailRenderer.js'
import { deliverEmail } from './emailProvider.js'
import * as emailRepo from './emailRepository.js'

const VALID_SCOPES = new Set(['GLOBAL', 'SHARED', 'EVENT', 'ADMINISTRATION'])

export async function listTemplates(queryParams = {}) {
  const scope = queryParams.module_scope ? String(queryParams.module_scope).trim().toUpperCase() : ''
  return emailRepo.listTemplates({ moduleScope: scope })
}

export async function createTemplate(payload, req = null) {
  const templateKey = toNullableTrimmedString(payload.template_key)?.toUpperCase().replace(/\s+/g, '_')
  const name = toNullableTrimmedString(payload.name)
  const moduleScope = toNullableTrimmedString(payload.module_scope)?.toUpperCase() || 'SHARED'
  const subjectTemplate = toNullableTrimmedString(payload.subject_template)

  if (!templateKey || !name || !subjectTemplate) {
    throw new AppError('template_key, name, and subject_template are required.', 422)
  }
  if (!VALID_SCOPES.has(moduleScope)) {
    throw new AppError(`module_scope must be one of: ${[...VALID_SCOPES].join(', ')}.`, 422)
  }

  const versionNo = await emailRepo.getNextTemplateVersion(templateKey)
  const created = await emailRepo.createTemplate({
    template_key: templateKey,
    name,
    module_scope: moduleScope,
    subject_template: subjectTemplate,
    body_html: toNullableTrimmedString(payload.body_html),
    body_text: toNullableTrimmedString(payload.body_text),
    variables_schema: payload.variables_schema || null,
    version_no: versionNo,
    status: 'ACTIVE',
    created_by_user_id: req?.user?.user_id ?? null,
  })

  await logAudit({
    req,
    moduleName: 'SHARED',
    entityType: 'infra_email_templates',
    entityId: created.template_id,
    action: 'EMAIL_TEMPLATE_CREATE',
    newValues: { template_key: created.template_key, version_no: created.version_no },
  })

  return created
}

/**
 * Queue an email message (optionally rendered from a template key or ID).
 * Reusable by both Event Management (`evt_notification_events`) and Administration (`adm_email_campaigns`).
 */
export async function queueEmail(payload, { req = null, client = null, sendImmediately = true } = {}) {
  const toEmail = normalizeEmail(payload.to_email)
  if (!isValidEmail(toEmail)) {
    throw new AppError('A valid recipient to_email is required.', 422)
  }

  let template = null
  if (payload.template_id) {
    template = await emailRepo.findTemplateById(parsePositiveInt(payload.template_id, 'template_id'))
    if (!template) throw new AppError('Email template not found.', 404)
  } else if (payload.template_key) {
    template = await emailRepo.findLatestActiveTemplateByKey(String(payload.template_key).trim().toUpperCase())
    if (!template) throw new AppError(`Active email template "${payload.template_key}" not found.`, 404)
  }

  const variables = payload.variables || {}
  const subject = template
    ? renderTemplateString(template.subject_template, variables)
    : toNullableTrimmedString(payload.subject)
  const bodyHtml = template?.body_html
    ? renderTemplateString(template.body_html, variables, { escapeForHtml: true })
    : toNullableTrimmedString(payload.body_html)
  const bodyText = template?.body_text
    ? renderTemplateString(template.body_text, variables)
    : toNullableTrimmedString(payload.body_text)

  if (!subject) throw new AppError('subject is required when no template is supplied.', 422)
  if (!bodyHtml && !bodyText) {
    throw new AppError('At least one of body_html or body_text is required.', 422)
  }

  const message = await emailRepo.createMessage(
    {
      template_id: template?.template_id ?? null,
      recipient_user_id: payload.recipient_user_id ?? null,
      to_email: toEmail,
      cc_json: Array.isArray(payload.cc) ? payload.cc : null,
      bcc_json: Array.isArray(payload.bcc) ? payload.bcc : null,
      subject,
      body_html: bodyHtml,
      body_text: bodyText,
      source_module: toNullableTrimmedString(payload.source_module)?.toUpperCase() || 'SHARED',
      source_entity_type: toNullableTrimmedString(payload.source_entity_type),
      source_entity_id: payload.source_entity_id ?? null,
    },
    client,
  )

  if (sendImmediately && !client) {
    return attemptDelivery(message.message_id, req)
  }

  return message
}

/**
 * Attempt delivery of a queued/failed email message and log the attempt in infra_email_delivery_attempts.
 */
export async function attemptDelivery(messageId, req = null) {
  const id = parsePositiveInt(messageId, 'messageId')
  const message = await emailRepo.findMessageById(id)
  if (!message) throw new AppError('Email message not found.', 404)

  if (message.status === 'SENT') {
    return { message, attempts: await emailRepo.listAttemptsByMessage(id) }
  }

  const attemptNo = await emailRepo.getNextAttemptNumber(id)
  if (attemptNo > env.email.maxRetries) {
    throw new AppError(`Maximum retry limit (${env.email.maxRetries}) reached for this message.`, 409)
  }

  try {
    const result = await deliverEmail({
      to: message.to_email,
      cc: message.cc_json,
      bcc: message.bcc_json,
      subject: message.subject,
      html: message.body_html,
      text: message.body_text,
    })

    await emailRepo.recordDeliveryAttempt({
      message_id: id,
      attempt_no: attemptNo,
      provider: result.provider,
      provider_message_id: result.providerMessageId,
      status: 'SENT',
    })

    const updated = await emailRepo.updateMessageStatus(id, { status: 'SENT', sentAt: true, lastError: null })

    await logAudit({
      req,
      moduleName: 'SHARED',
      entityType: 'infra_email_messages',
      entityId: id,
      action: 'EMAIL_SENT',
      newValues: { attempt_no: attemptNo, provider: result.provider, to_email: message.to_email },
    })

    return { message: updated, attempts: await emailRepo.listAttemptsByMessage(id) }
  } catch (err) {
    const errorMsg = err?.message || 'Email delivery failed.'
    await emailRepo.recordDeliveryAttempt({
      message_id: id,
      attempt_no: attemptNo,
      provider: env.email.smtpHost ? env.email.provider : 'DRY_RUN',
      status: 'FAILED',
      error_message: errorMsg,
    })

    const updated = await emailRepo.updateMessageStatus(id, {
      status: 'FAILED',
      failedAt: true,
      lastError: errorMsg,
    })

    return { message: updated, attempts: await emailRepo.listAttemptsByMessage(id) }
  }
}

export async function listMessages(queryParams = {}) {
  const { page, limit, offset } = parsePagination(queryParams, { defaultLimit: 20, maxLimit: 100 })
  const { rows, total } = await emailRepo.listMessages({
    status: queryParams.status ? String(queryParams.status).trim().toUpperCase() : '',
    sourceModule: queryParams.source_module ? String(queryParams.source_module).trim().toUpperCase() : '',
    limit,
    offset,
  })
  return {
    data: rows,
    pagination: buildPaginationMeta({ page, limit, total }),
  }
}

export async function getMessageDetails(messageId) {
  const id = parsePositiveInt(messageId, 'messageId')
  const message = await emailRepo.findMessageById(id)
  if (!message) throw new AppError('Email message not found.', 404)
  const attempts = await emailRepo.listAttemptsByMessage(id)
  return { message, attempts }
}
