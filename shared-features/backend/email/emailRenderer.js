import { escapeHtml } from '../utils/validation.js'

const TOKEN_PATTERN = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g

function lookupValue(variables, path) {
  if (!variables || typeof variables !== 'object') return undefined
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), variables)
}

/**
 * Render a template string replacing `{{variable}}` tokens.
 * Escapes values when `escapeForHtml` is true to prevent injection.
 */
export function renderTemplateString(template, variables = {}, { escapeForHtml = false } = {}) {
  if (typeof template !== 'string') return ''
  return template.replace(TOKEN_PATTERN, (_match, key) => {
    const val = lookupValue(variables, key)
    if (val === undefined || val === null) return ''
    return escapeForHtml ? escapeHtml(val) : String(val)
  })
}
