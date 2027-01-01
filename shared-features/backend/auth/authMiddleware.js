import env from '../../../server/config/env.js'
import { AppError } from '../utils/errors.js'
import { verifyAuthToken } from './password.js'
import { getAuthenticatedUser } from './authService.js'
import { resolveClubSession } from './clubSession.js'

function extractJwtToken(req) {
  const cookieToken = req.cookies?.[env.auth.cookieName]
  if (cookieToken) return cookieToken

  const authHeader = req.headers.authorization
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) return token
  }

  return null
}

function invalidTokenError() {
  return new AppError(
    'Session is invalid or expired. Please sign in again.',
    401,
    null,
    'TOKEN_INVALID',
  )
}

/**
 * Resolve `req.user` from either the shared JWT (cookie/Bearer) or the
 * legacy club session cookie. Loads live user status, roles, and permissions.
 */
async function resolveRequestUser(req) {
  if (req.user?.user_id) return req.user

  const jwtToken = extractJwtToken(req)
  let jwtError = null

  if (jwtToken) {
    let decoded
    try {
      decoded = verifyAuthToken(jwtToken)
    } catch {
      jwtError = invalidTokenError()
    }

    if (decoded) {
      const userId = Number(decoded?.sub)
      if (!Number.isInteger(userId) || userId <= 0) {
        throw invalidTokenError()
      }
      const user = await getAuthenticatedUser(userId)
      req.user = user
      return user
    }
  }

  const clubSession = resolveClubSession(req)
  if (clubSession.present) {
    if (clubSession.userId) {
      try {
        const user = await getAuthenticatedUser(clubSession.userId)
        req.user = user
        return user
      } catch (err) {
        if (jwtError) throw jwtError
        if (err instanceof AppError) throw err
        throw new AppError('Sign in to continue', 401, null, 'UNAUTHENTICATED')
      }
    }
    if (jwtError) throw jwtError
    throw new AppError('Sign in to continue', 401, null, 'UNAUTHENTICATED')
  }

  if (jwtError) throw jwtError
  throw new AppError('Authentication required.', 401, null, 'UNAUTHENTICATED')
}

/**
 * Require a valid authenticated user session (shared JWT cookie/Bearer token
 * or legacy club session cookie). Loads the merged user into `req.user`.
 */
export async function requireAuth(req, _res, next) {
  try {
    await resolveRequestUser(req)
    return next()
  } catch (err) {
    return next(err)
  }
}

/**
 * Optional auth: populates `req.user` when a valid session is present,
 * otherwise continues without failing.
 */
export async function optionalAuth(req, _res, next) {
  try {
    await resolveRequestUser(req)
  } catch {
    // Ignore missing/invalid optional sessions
  }
  return next()
}
