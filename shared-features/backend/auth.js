import { queue } from './delivery.js'
import pool from './database/db.js'
import { randomInt, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { rateLimit } from 'express-rate-limit'
import { query } from './database/db.js'
import { wrap, check, str } from './workflow.js'
const sessions = new Map(),
  challenges = new Map()
setInterval(() => {
  for (const [email, x] of challenges) if (x.until < Date.now()) challenges.delete(email)
}, 60000).unref()
const ttl = 8 * 3600000
setInterval(() => {
  for (const [k, s] of sessions) if (s.until < Date.now()) sessions.delete(k)
}, 60000).unref()
const cookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api',
}
const key = (req) => req.headers.cookie?.match(/(?:^|; *)club=([a-f0-9]{64})(?:;|$)/)?.[1]
export async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  const hash = await promisify(scrypt)(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
  return 's1:' + salt + ':' + hash.toString('hex')
}
async function identity(uid) {
  const {
    rows: [user],
  } = await query(
    `select u.user_id,u.email,coalesce(p.full_name,split_part(u.email,'@',1)) as "fullName",
 exists(select from core_user_roles a join core_roles r using(role_id) join core_role_permissions rp using(role_id) join core_permissions perm using(permission_id) where perm.permission_key='club.manage' and perm.module_scope='GLOBAL' and a.user_id=u.user_id and a.status='ACTIVE' and r.status='ACTIVE'  and r.module_scope='GLOBAL' and a.scope_entity_id is null and coalesce(a.scope_module,'GLOBAL')='GLOBAL' and (a.expires_at is null or a.expires_at>now())) admin
 from core_users u left join core_user_profiles p using(user_id) where u.user_id=$1 and u.status='ACTIVE'`,
    [uid],
  )
  return user
}
export function mountAuth(router) {
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      !req.is('application/json') &&
      req.headers['x-club-request'] !== '1'
    )
      return res.sendStatus(415)
    next()
  })
  router.post(
    ['/login', '/signup'],
    rateLimit({ windowMs: 600000, limit: 25 }),
    wrap(async (req, res) => {
      const email = str(req.body.email, 255).toLowerCase(),
        password = req.body.password
      check(
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
          typeof password === 'string' &&
          password.length <= 256,
        'Invalid credentials',
      )
      let uid
      if (req.path === '/signup') {
        check(password.length >= 12, 'Use at least 12 characters')
        const verify = process.env.NODE_ENV === 'production' || process.env.VERIFY_EMAIL === 'true'
        if (verify) {
          check(
            process.env.SMTP_URL && process.env.MAIL_FROM,
            'Registration requires email delivery. Contact the club.',
            503,
          )
          const previous = challenges.get(email)
          if (!req.body.code) {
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
              previous.code === req.body.code,
            'Invalid or expired code',
            400,
          )
          challenges.delete(email)
        }
        const result = await query(
          'insert into core_users(email,password_hash,email_verified_at) values ($1,$2,case when $3 then now() end) returning user_id',
          [email, await passwordHash(password), verify],
        )
        uid = result.rows[0].user_id
      } else {
        const {
          rows: [account],
        } = await query(
          "select user_id,password_hash from core_users where email=$1 and status='ACTIVE' and auth_provider='LOCAL'",
          [email],
        )
        const saved = account?.password_hash || ''
        const computed = await passwordHash(password, saved.split(':')[1])
        check(
          Buffer.byteLength(saved) === Buffer.byteLength(computed) &&
            timingSafeEqual(Buffer.from(saved), Buffer.from(computed)),
          'Invalid email or password',
          401,
        )
        uid = account.user_id
      }
      const user = await identity(uid)
      check(user, 'Account unavailable', 403)
      const token = randomBytes(32).toString('hex')
      sessions.delete(key(req))
      sessions.set(token, { uid, until: Date.now() + ttl })
      res.cookie('club', token, { ...cookie, maxAge: ttl }).json(user)
    }),
  )
  router.post('/logout', (req, res) => {
    sessions.delete(key(req))
    res.clearCookie('club', cookie).sendStatus(204)
  })
  router.use(
    wrap(async (req, res, next) => {
      const session = sessions.get(key(req))
      check(session && session.until > Date.now(), 'Sign in to continue', 401)
      req.user = await identity(session.uid)
      check(req.user, 'Account unavailable', 401)
      next()
    }),
  )
  router.get('/me', (req, res) => res.json(req.user))
}
