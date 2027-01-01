import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import env from '../../../server/config/env.js'
import { AppError } from '../utils/errors.js'

const SALT_ROUNDS = 12
const scryptAsync = promisify(scrypt)

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS)
}

async function verifyScryptPassword(plainPassword, passwordHash) {
  const parts = passwordHash.split(':')
  if (parts.length !== 3 || parts[0] !== 's1') return false

  const [, salt, hex] = parts
  if (!salt || !hex || hex.length % 2 !== 0) return false

  const expected = Buffer.from(hex, 'hex')
  const actual = await scryptAsync(plainPassword, salt, expected.length, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 67108864,
  })
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/**
 * Verify a password against either the shared bcrypt format or the legacy
 * `s1:<salt>:<hex>` scrypt format used by the club workflow provisioner.
 */
export async function verifyPassword(plainPassword, passwordHash) {
  if (!passwordHash || typeof plainPassword !== 'string') return false

  if (typeof passwordHash === 'string' && passwordHash.startsWith('s1:')) {
    try {
      return await verifyScryptPassword(plainPassword, passwordHash)
    } catch {
      return false
    }
  }

  try {
    return await bcrypt.compare(plainPassword, passwordHash)
  } catch {
    return false
  }
}

export function signAuthToken(payload) {
  if (!env.auth.jwtSecret) {
    throw new AppError('JWT_SECRET is not configured on the server.', 500, null, 'CONFIG_ERROR')
  }
  return jwt.sign(payload, env.auth.jwtSecret, { expiresIn: env.auth.jwtExpiresIn })
}

export function verifyAuthToken(token) {
  if (!env.auth.jwtSecret) {
    throw new AppError('JWT_SECRET is not configured on the server.', 500, null, 'CONFIG_ERROR')
  }
  return jwt.verify(token, env.auth.jwtSecret)
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: env.isProduction ? 'none' : 'lax',
    secure: env.auth.cookieSecure,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  }
}

export function clearAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: env.isProduction ? 'none' : 'lax',
    secure: env.auth.cookieSecure,
    path: '/',
  }
}
