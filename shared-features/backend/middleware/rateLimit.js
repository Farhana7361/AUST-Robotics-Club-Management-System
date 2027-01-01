import { AppError } from '../utils/errors.js'

/**
 * Lightweight in-memory rate limiter for auth / sensitive endpoints.
 * Sufficient for single-instance deployment; swap for Redis store in multi-node prod.
 *
 * @param {{ windowMs?: number, max?: number, message?: string }} [options]
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 50,
  message = 'Too many requests. Please try again later.',
} = {}) {
  const buckets = new Map()

  const cleanup = setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) buckets.delete(key)
    }
  }, windowMs)
  if (typeof cleanup.unref === 'function') cleanup.unref()

  return (req, res, next) => {
    const key = req.context?.ipAddress || req.ip || 'unknown'
    const now = Date.now()
    const current = buckets.get(key)

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs })
      return next()
    }

    current.count += 1
    if (current.count > max) {
      const retryAfterSec = Math.ceil((current.resetAt - now) / 1000)
      res.setHeader('Retry-After', String(retryAfterSec))
      return next(new AppError(message, 429, null, 'RATE_LIMITED'))
    }

    return next()
  }
}
