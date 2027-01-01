/**
 * Standard application HTTP error.
 * Matches existing module controller contract: { error, details }
 */
export class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} [status=500]
   * @param {Array<string>|object|null} [details=null]
   * @param {string|null} [code=null]
   */
  constructor(message, status = 500, details = null, code = null) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.details = details
    this.code = code
  }
}

/**
 * Convert common PostgreSQL error codes into safe HTTP AppErrors.
 * Returns null if the error is not a recognized PG error.
 * @param {any} err
 * @returns {AppError|null}
 */
export function mapPgError(err) {
  if (!err || typeof err.code !== 'string') return null

  switch (err.code) {
    case '23505':
      return new AppError('A record with that unique value already exists.', 409, null, 'DUPLICATE_ENTRY')
    case '23503':
      return new AppError('Referenced record does not exist or is still in use.', 409, null, 'FOREIGN_KEY_VIOLATION')
    case '23502':
      return new AppError('A required field is missing.', 422, null, 'NOT_NULL_VIOLATION')
    case '22P02':
      return new AppError('Invalid input format.', 400, null, 'INVALID_INPUT_SYNTAX')
    case '23514':
      return new AppError('Input failed database validation constraint.', 422, null, 'CHECK_VIOLATION')
    default:
      return null
  }
}
