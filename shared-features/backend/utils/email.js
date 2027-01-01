const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Normalize an email consistently across all application paths.
 * Matches DATABASE_RULES.md section 10: trim -> lowercase.
 * @param {unknown} email
 * @returns {string}
 */
export function normalizeEmail(email) {
  if (typeof email !== 'string') return ''
  return email.trim().toLowerCase()
}

/**
 * Validate a normalized or raw email string.
 * @param {unknown} email
 * @returns {boolean}
 */
export function isValidEmail(email) {
  const normalized = normalizeEmail(email)
  return normalized.length > 0 && normalized.length <= 255 && EMAIL_PATTERN.test(normalized)
}
