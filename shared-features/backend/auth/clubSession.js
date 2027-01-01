import { randomBytes } from 'node:crypto'
import env from '../../../server/config/env.js'

const sessions = new Map()
export const CLUB_SESSION_TTL_MS = 8 * 60 * 60 * 1000

setInterval(() => {
  const now = Date.now()
  for (const [token, session] of sessions) {
    if (session.until <= now) sessions.delete(token)
  }
}, 60000).unref()

export const CLUB_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax',
  path: '/api',
}

export function getClubSessionKey(req) {
  return req.headers.cookie?.match(/(?:^|; *)club=([a-f0-9]{64})(?:;|$)/)?.[1]
}

export function createClubSession(uid) {
  const token = randomBytes(32).toString('hex')
  sessions.set(token, { uid, until: Date.now() + CLUB_SESSION_TTL_MS })
  return token
}

export function replaceClubSession(req, uid) {
  const previous = getClubSessionKey(req)
  if (previous) sessions.delete(previous)
  return createClubSession(uid)
}

export function deleteClubSession(req) {
  const token = getClubSessionKey(req)
  if (token) sessions.delete(token)
}

export function resolveClubSession(req) {
  const token = getClubSessionKey(req)
  if (!token) return { present: false, userId: null }

  const session = sessions.get(token)
  if (!session) return { present: true, userId: null }

  if (session.until <= Date.now()) {
    sessions.delete(token)
    return { present: true, userId: null }
  }

  return { present: true, userId: session.uid }
}

export function setClubSessionCookie(res, token) {
  res.cookie('club', token, { ...CLUB_COOKIE_OPTIONS, maxAge: CLUB_SESSION_TTL_MS })
}

export function clearClubSessionCookie(res) {
  res.clearCookie('club', CLUB_COOKIE_OPTIONS)
}
