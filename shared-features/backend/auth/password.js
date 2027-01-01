import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import env from '../../../server/config/env.js'
import { AppError } from '../utils/errors.js'

const SALT_ROUNDS = 12

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS)
}

export async function verifyPassword(plainPassword, passwordHash) {
  if (!passwordHash) return false
  return bcrypt.compare(plainPassword, passwordHash)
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
