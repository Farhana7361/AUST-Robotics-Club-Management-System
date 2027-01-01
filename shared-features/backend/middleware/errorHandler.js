import env from '../../../server/config/env.js'
import { mapPgError } from '../utils/errors.js'

/**
 * Global Express error handler.
 * Keeps the repo's consistent error shape: { error, details, code? }
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  const mappedPg = mapPgError(err)
  const effective = mappedPg || err

  const status = effective.status || effective.statusCode || 500
  const isServerError = status >= 500

  if (isServerError && env.nodeEnv !== 'test') {
    console.error(`[error] ${req.method} ${req.originalUrl} (${status}):`, err?.message || err)
  }

  const payload = {
    error: isServerError && env.isProduction
      ? 'An unexpected server error occurred.'
      : (effective.message || 'Internal server error.'),
  }

  if (effective.details) payload.details = effective.details
  if (effective.code) payload.code = effective.code

  return res.status(status).json(payload)
}
