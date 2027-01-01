import { Router } from 'express'
import { action, manager, one, rows, str, check } from './workflow.js'
import { listTemplates, revise } from './templates.js'
const router = Router()
const shared = (fn) => action('SHARED', fn)
router.get(
  '/',
  shared(async (c, u) => {
    const [profile] = await rows(
      c,
      'select full_name,phone,address_text,date_of_birth,gender from core_user_profiles where user_id=$1',
      u.user_id,
    )
    if (!u.admin) return { profile: profile || {} }
    return {
      profile: profile || {},
      templates: await listTemplates(c),
      smtp: Boolean(process.env.SMTP_URL && process.env.MAIL_FROM),
      mail: await rows(
        c,
        `select message_id,status,subject,to_email,last_error,body_text from infra_email_messages where source_entity_type in ('campaign','registration') order by message_id desc limit 30`,
      ),
      audit: await rows(
        c,
        `select audit_log_id,actor_user_id,module_name,entity_type,action,created_at from infra_audit_logs order by audit_log_id desc limit 50`,
      ),
      admins: await rows(
        c,
        `select distinct email from core_user_roles a join core_roles using(role_id) join core_users using(user_id) where a.status='ACTIVE' and role_key='CLUB_ADMIN' and scope_entity_id is null and coalesce(scope_module,'GLOBAL')='GLOBAL' and (expires_at is null or expires_at>now()) order by email`,
      ),
    }
  }),
)
router.post(
  '/profile',
  shared(async (c, u, b) => {
    const optional = (v, n) => (v ? str(v, n) : null)
    await c.query(
      `insert into core_user_profiles(user_id,full_name,phone,address_text,date_of_birth,gender) values($1,$2,$3,$4,$5,$6) on conflict(user_id) do update set full_name=excluded.full_name,phone=excluded.phone,address_text=excluded.address_text,date_of_birth=excluded.date_of_birth,gender=excluded.gender,updated_at=now()`,
      [
        u.user_id,
        str(b.full_name),
        optional(b.phone, 50),
        optional(b.address_text, 500),
        optional(b.date_of_birth, 10),
        optional(b.gender, 30),
      ],
    )
  }),
)
router.post('/templates', manager, shared(revise))
router.post(
  '/access',
  manager,
  shared(async (c, u, b) => {
    const { user_id } = await one(
      c,
      "select user_id from core_users where email=$1 and status='ACTIVE' for update",
      str(b.email, 255).toLowerCase(),
    )
    check(user_id !== u.user_id, 'You cannot change your own access')
    const { role_id } = await one(
      c,
      "select role_id from core_roles where role_key='CLUB_ADMIN' and module_scope='GLOBAL' and status='ACTIVE'",
    )
    check(['grant', 'revoke'].includes(b.operation))
    const existing = await rows(
      c,
      "select user_role_id from core_user_roles where user_id=$1 and role_id=$2 and status='ACTIVE' and scope_entity_id is null and coalesce(scope_module,'GLOBAL')='GLOBAL' and (expires_at is null or expires_at>now())",
      user_id,
      role_id,
    )
    if (b.operation === 'grant') {
      check(!existing.length, 'Already assigned')
      await c.query(
        'insert into core_user_roles(user_id,role_id,assigned_by_user_id) values($1,$2,$3)',
        [user_id, role_id, u.user_id],
      )
    } else {
      check(existing.length, 'No assignment found')
      await c.query(
        "update core_user_roles set status='REVOKED',expires_at=now() where user_role_id=any($1::bigint[])",
        [existing.map((r) => r.user_role_id)],
      )
    }
    await c.query(
      "insert into infra_audit_logs(actor_user_id,module_name,entity_type,entity_id,action) values($1,'SHARED','CLUB_ADMIN',$2,$3)",
      [u.user_id, user_id, b.operation],
    )
  }),
)
export default router
