import crypto from 'node:crypto'

/**
 * Attach request metadata for audit logging and tracing.
 */
export function requestContext(req, res, next) {
  const forwarded = req.headers['x-forwarded-for']
  const ipAddress = typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.ip || req.socket?.remoteAddress || null

  const userAgent = typeof req.headers['user-agent'] === 'string'
    ? req.headers['user-agent'].slice(0, 500)
    : null

  const requestId = req.headers['x-request-id'] || crypto.randomUUID()

  req.context = {
    requestId,
    ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
    userAgent,
  }

  res.setHeader('X-Request-Id', requestId)
  next()
}
