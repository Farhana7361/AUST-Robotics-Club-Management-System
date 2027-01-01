import { Router } from 'express'
import { randomInt, randomBytes, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { rateLimit } from 'express-rate-limit'
import env from '../../server/config/env.js'
import pool, { query } from './database/db.js'
import { queue } from './delivery.js'
import { wrap, check, str } from './workflow.js'
import { getAuthenticatedUser } from './auth/authService.js'
import { clearAuthCookieOptions, verifyPassword } from './auth/password.js'
import { requireAuth } from './auth/authMiddleware.js'
import {
  clearClubSessionCookie,
  deleteClubSession,
  replaceClubSession,
  setClubSessionCookie,
} from './auth/clubSession.js'

const challenges = new Map()

setInterval(() => {
  for (const [email, challenge] of challenges) {
    if (challenge.until < Date.now()) challenges.delete(email)
  }
}, 60000).unref()

/**
 * Legacy `s1:<salt>:<hex>` scrypt password hash. Kept for the club
 * provisioner and compatibility with existing club accounts. Shared login
 * endpoints verify both this format and bcrypt hashes.
 */
export async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  const hash = await promisify(scrypt)(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 67108864,
  })
  return 's1:' + salt + ':' + hash.toString('hex')
}

export async function identity(uid) {
  return getAuthenticatedUser(uid)
}

function onlyJsonOrClubHeader(req, res, next) {
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
    !req.is('application/json') &&
    req.headers['x-club-request'] !== '1'
  ) {
    return res.sendStatus(415)
  }
  return next()
}

/**
 * Root-level legacy club auth endpoints:
 *   POST /login, POST /signup, POST /logout, GET /me
 * Mounted at the API root in server/routes.js.
 */
export function createClubAuthRouter() {
  const router = Router()

  router.post(
    ['/login', '/signup'],
    onlyJsonOrClubHeader,
    rateLimit({ windowMs: 600000, limit: 25 }),
    wrap(async (req, res) => {
      const body = req.body || {}
      const email = str(body.email, 255).toLowerCase()
      const password = body.password
      check(
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
          typeof password === 'string' &&
          password.length <= 256,
        'Invalid credentials',
      )

      let uid
      if (req.path === '/signup') {
        check(password.length >= 12, 'Use at least 12 characters')
        const verify =
          process.env.NODE_ENV === 'production' || process.env.VERIFY_EMAIL === 'true'

        if (verify) {
          check(
            process.env.SMTP_URL && process.env.MAIL_FROM,
            'Registration requires email delivery. Contact the club.',
            503,
          )
          const previous = challenges.get(email)
          if (!body.code) {
            check(
              !previous || Date.now() > previous.sent + 60000,
              'Wait one minute before requesting another code.',
              429,
            )
            const code = String(randomInt(100000, 1000000))
            await queue(
              pool,
              'SHARED',
              'signup',
              null,
              email,
              'AUSTRC email verification',
              'Your verification code is ' + code + '. It expires in 10 minutes.',
            )
            challenges.set(email, { code, tries: 5, sent: Date.now(), until: Date.now() + 600000 })
            return res.status(202).json({ verification: true })
          }
          check(
            previous &&
              previous.until > Date.now() &&
              previous.tries-- > 0 &&
              previous.code === body.code,
            'Invalid or expired code',
            400,
          )
          challenges.delete(email)
        }

        const fullName =
          typeof body.full_name === 'string'
            ? body.full_name.trim().slice(0, 200)
            : typeof body.fullName === 'string'
              ? body.fullName.trim().slice(0, 200)
              : ''

        const result = await query(
          'insert into core_users(email,password_hash,email_verified_at) values ($1,$2,case when $3 then now() end) returning user_id',
          [email, await passwordHash(password), verify],
        )
        uid = result.rows[0].user_id
        if (fullName) {
          await query(
            'insert into core_user_profiles(user_id,full_name) values($1,$2) on conflict(user_id) do update set full_name=excluded.full_name',
            [uid, fullName],
          )
        }
      } else {
        const {
          rows: [account],
        } = await query(
          "select user_id,password_hash from core_users where lower(email)=lower($1) and status='ACTIVE' and auth_provider='LOCAL'",
          [email],
        )
        const valid = account ? await verifyPassword(password, account.password_hash) : false
        check(valid, 'Invalid email or password', 401)
        uid = account.user_id
      }

      const user = await getAuthenticatedUser(uid)
      check(user, 'Account unavailable', 403)
      const token = replaceClubSession(req, uid)
      setClubSessionCookie(res, token)
      return res.json(user)
    }),
  )

  router.post('/logout', onlyJsonOrClubHeader, (req, res) => {
    deleteClubSession(req)
    clearClubSessionCookie(res)
    res.clearCookie(env.auth.cookieName, clearAuthCookieOptions())
    return res.sendStatus(204)
  })

  router.get('/me', requireAuth, (req, res) => res.json(req.user))

  return router
}

export function mountAuth(router) {
  router.use(createClubAuthRouter())
}
