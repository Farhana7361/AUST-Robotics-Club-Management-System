import env from '../../../server/config/env.js'
import { AppError } from '../utils/errors.js'
import { verifyAuthToken } from './password.js'
import { getAuthenticatedUser } from './authService.js'

function extractToken(req) {
  const cookieToken = req.cookies?.[env.auth.cookieName]
  if (cookieToken) return cookieToken

  const authHeader = req.headers.authorization
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim()
  }

  return null
}

/**
 * Require a valid authenticated user session (HTTP-only cookie or Bearer token).
 * Loads live user status, roles, and effective permissions into `req.user`.
 */
export async function requireAuth(req, _res, next) {
  try {
    const token = extractToken(req)
    if (!token) {
      throw new AppError('Authentication required.', 401, null, 'UNAUTHENTICATED')
    }

    let decoded
    try {
      decoded = verifyAuthToken(token)
    } catch {
      throw new AppError('Session is invalid or expired. Please sign in again.', 401, null, 'TOKEN_INVALID')
    }

    const userId = Number(decoded?.sub)
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new AppError('Session token payload is invalid.', 401, null, 'TOKEN_INVALID')
    }

    req.user = await getAuthenticatedUser(userId)
    return next()
  } catch (err) {
    return next(err)
  }
}

/**
 * Optional auth: populates `req.user` when a valid token is present, otherwise continues.
 */
export async function optionalAuth(req, _res, next) {
  const token = extractToken(req)
  if (!token) return next()

  try {
    const decoded = verifyAuthToken(token)
    const userId = Number(decoded?.sub)
    if (Number.isInteger(userId) && userId > 0) {
      req.user = await getAuthenticatedUser(userId)
    }
  } catch {
    // Ignore invalid optional tokens
  }
  return next()
}
