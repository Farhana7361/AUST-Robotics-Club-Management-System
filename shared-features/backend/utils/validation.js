import { AppError } from './errors.js'

/** Check a YYYY-MM-DD string against the actual calendar date. */
export function isValidCalendarDate(value) {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/**
 * Parse a positive integer ID (route params / body foreign keys).
 * @param {unknown} value
 * @param {string} [fieldName='id']
 * @returns {number}
 */
export function parsePositiveInt(value, fieldName = 'id') {
  const num = Number(value)
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`Invalid ${fieldName}. Expected a positive integer.`, 400)
  }
  return num
}

/**
 * Trim a string safely, returning null when empty.
 * @param {unknown} value
 * @returns {string|null}
 */
export function toNullableTrimmedString(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

/**
 * Validate a plain object contains non-empty values for required keys.
 * Returns an array of error messages.
 * @param {Record<string, any>} payload
 * @param {Array<string>} keys
 */
export function checkRequiredFields(payload, keys) {
  const errors = []
  for (const key of keys) {
    const val = payload?.[key]
    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      errors.push(`${key} is required.`)
    }
  }
  return errors
}

/**
 * Escape HTML special characters to prevent XSS in templates.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return ''
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
