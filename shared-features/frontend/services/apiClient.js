const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'

let unauthorizedHandler = null

/**
 * Register a global handler invoked when an API request returns 401.
 * AuthContext registers this so expired sessions clear cleanly.
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

/**
 * Rich API error preserving HTTP status, server error message, details, and code.
 * Also keeps `message` readable for existing consumers.
 */
export class ApiError extends Error {
  constructor(message, { status = 500, details = null, code = null, raw = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
    this.code = code
    this.raw = raw
  }
}

/**
 * Normalize API errors (including 401/403) into user-friendly messages.
 */
export function formatApiError(err, fallback = 'An unexpected error occurred.') {
  if (err?.status === 401) {
    return err.message || 'Your session has expired. Please sign in again.'
  }
  if (err?.status === 403) {
    return err.message || 'You do not have permission to perform this action.'
  }
  if (err?.details && Array.isArray(err.details) && err.details.length > 0) {
    return `${err.message || fallback} (${err.details.join(', ')})`
  }
  if (err?.message) {
    try {
      const parsed = JSON.parse(err.message)
      if (parsed.error) return parsed.error
    } catch {
      return err.message
    }
  }
  return fallback
}

async function parseErrorResponse(response) {
  const text = await response.text()
  if (!text) {
    return new ApiError(`Request failed with status ${response.status}`, { status: response.status })
  }

  try {
    const json = JSON.parse(text)
    const msg = json.error || json.message || `Request failed with status ${response.status}`
    return new ApiError(msg, {
      status: response.status,
      details: json.details || null,
      code: json.code || null,
      raw: json,
    })
  } catch {
    return new ApiError(text, { status: response.status })
  }
}

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData
  const headers = isFormData
    ? { ...options.headers }
    : { 'Content-Type': 'application/json', ...options.headers }

  const response = await fetch(`${baseUrl}${path}`, {
    credentials: 'include',
    ...options,
    headers,
  })

  if (!response.ok) {
    const error = await parseErrorResponse(response)
    if (response.status === 401 && unauthorizedHandler && !options.skipAuthRedirect) {
      unauthorizedHandler(error)
    }
    throw error
  }

  if (options.responseType === 'blob') {
    return {
      blob: await response.blob(),
      contentType: response.headers.get('content-type') || 'application/octet-stream',
      disposition: response.headers.get('content-disposition') || '',
    }
  }

  const contentType = response.headers.get('content-type')
  return contentType && contentType.includes('application/json') ? response.json() : null
}

function buildQueryString(params) {
  if (!params || typeof params !== 'object') return ''
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value))
    }
  }
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

const apiClient = {
  baseUrl,
  buildQueryString,
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options) =>
    request(path, { ...options, method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body) }),
  put: (path, body, options) =>
    request(path, { ...options, method: 'PUT', body: body instanceof FormData ? body : JSON.stringify(body) }),
  patch: (path, body, options) =>
    request(path, { ...options, method: 'PATCH', body: body instanceof FormData ? body : JSON.stringify(body) }),
  delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
  upload: (path, formData, options) =>
    request(path, { ...options, method: 'POST', body: formData }),
  download: (path, options) =>
    request(path, { ...options, method: 'GET', responseType: 'blob' }),
}

export default apiClient
