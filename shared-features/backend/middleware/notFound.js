import { AppError } from '../utils/errors.js'

/**
 * Return a consistent JSON 404 for unmatched API routes.
 */
export function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, null, 'NOT_FOUND'))
}
