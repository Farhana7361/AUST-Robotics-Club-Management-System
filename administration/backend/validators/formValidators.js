// Adapted from imran-saleh110's form builder in PR #8.
import { isValidCalendarDate } from '../../../shared-features/backend/utils/validation.js'
const FORM_STATUSES = ['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED']
const FORM_TYPES = [
  'general_member_recruitment',
  'sub_executive_recruitment',
  'workshop',
  'bootcamp',
  'other',
]

const FORM_KEY_PATTERN = /^[a-z0-9][a-z0-9-]*$/
function asTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeFormKey(value) {
  return asTrimmedString(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .substring(0, 120)
}

function assertString(errors, value, field, { max, required = true }) {
  const text = asTrimmedString(value)

  if (!text) {
    if (required) errors.push({ field, message: `${field} is required` })
    return ''
  }

  if (max && text.length > max) {
    errors.push({ field, message: `${field} must be ${max} characters or fewer` })
  }

  return text
}

function assertEnum(errors, value, field, allowed, fallback) {
  const text = asTrimmedString(value).toUpperCase()

  if (!text) return fallback

  if (!allowed.includes(text)) {
    errors.push({ field, message: `${field} must be one of: ${allowed.join(', ')}` })
    return fallback
  }

  return text
}

function assertTimestamp(errors, value, field) {
  if (value != null && typeof value !== 'string') {
    errors.push({ field, message: field + ' must be a valid date-time' })
    return null
  }
  const text = asTrimmedString(value)
  if (!text) return null

  const parsed = new Date(text)
  if (!isValidCalendarDate(text.slice(0, 10)) || Number.isNaN(parsed.getTime())) {
    errors.push({ field, message: `${field} must be a valid date-time` })
    return null
  }

  return parsed.toISOString()
}

/** Returns the object when it is a plain JSON object, otherwise null. */
function assertJsonObject(value) {
  if (value == null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) return null
  return value
}

/**
 * Validates the create/update payload for a form (metadata only).
 * The club editor also accepts custom category names.
 */
export function validateFormPayload(body = {}, { partial = false, allowCustomType = false } = {}) {
  const errors = []
  const payload = {}

  if (body.form_key !== undefined || !partial) {
    // A missing key is derived from the title so the create form stays minimal.
    const key = normalizeFormKey(body.form_key || body.form_name || '')
    if (!key) {
      errors.push({
        field: 'form_key',
        message: 'form_key is required and cannot be derived from form_name',
      })
    } else if (!FORM_KEY_PATTERN.test(key)) {
      errors.push({
        field: 'form_key',
        message: 'form_key may only contain lowercase letters, numbers and hyphens',
      })
    } else {
      payload.form_key = key
    }
  }

  if (body.form_name !== undefined || !partial) {
    const name = assertString(errors, body.form_name, 'form_name', { max: 255 })
    if (name) payload.form_name = name
  }

  if (body.form_type !== undefined || !partial) {
    const rawType = asTrimmedString(body.form_type).toLowerCase()
    if (!rawType) {
      errors.push({ field: 'form_type', message: 'form_type is required' })
    } else if (allowCustomType) {
      payload.form_type = assertString(errors, body.form_type, 'form_type', { max: 80 })
    } else if (!FORM_TYPES.includes(rawType)) {
      errors.push({
        field: 'form_type',
        message: `form_type must be one of: ${FORM_TYPES.join(', ')}`,
      })
    } else {
      payload.form_type = rawType
    }
  }

  if (body.form_description !== undefined) {
    payload.form_description = asTrimmedString(body.form_description) || null
  } else if (!partial) {
    payload.form_description = null
  }

  if (body.status !== undefined) {
    payload.status = assertEnum(errors, body.status, 'status', FORM_STATUSES, 'DRAFT')
  } else if (!partial) {
    payload.status = 'DRAFT'
  }

  if (body.opening_time !== undefined) {
    payload.opening_time = assertTimestamp(errors, body.opening_time, 'opening_time')
  }
  if (body.closing_time !== undefined) {
    payload.closing_time = assertTimestamp(errors, body.closing_time, 'closing_time')
  }

  if (payload.opening_time && payload.closing_time && payload.opening_time >= payload.closing_time) {
    errors.push({ field: 'closing_time', message: 'closing_time must be after opening_time' })
  }

  if (body.settings !== undefined) {
    const settings = assertJsonObject(body.settings)
    if (settings === null) errors.push({ field: 'settings', message: 'settings must be an object' })
    else payload.settings = settings
  } else if (!partial) {
    payload.settings = {}
  }

  return { errors, payload }
}
