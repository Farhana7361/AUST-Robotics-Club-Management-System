import { passwordHash } from '../shared-features/backend/auth.js'
import { transaction } from '../shared-features/backend/database/db.js'
import { check, one } from '../shared-features/backend/workflow.js'
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
const password = process.env.ADMIN_PASSWORD
check(
  email?.includes('@') && password?.length >= 12 && password.length <= 256,
  'Supply ADMIN_EMAIL and a strong ADMIN_PASSWORD',
)
await transaction(async (c) => {
  const { user_id } = await one(
    c,
    `insert into core_users(email,password_hash) values($1,$2) on conflict(email) do update set password_hash=excluded.password_hash where core_users.status='ACTIVE' and core_users.auth_provider='LOCAL' returning user_id`,
    email,
    await passwordHash(password),
  )
  const { role_id } = await one(
    c,
    `insert into core_roles(role_key,role_name) values('CLUB_ADMIN','Club administrator') on conflict(role_key) do update set role_name=excluded.role_name returning role_id`,
  )
  const { permission_id } = await one(
    c,
    "insert into core_permissions(permission_key,permission_name) values('club.manage','Manage club operations') on conflict(permission_key) do update set permission_name=excluded.permission_name returning permission_id",
  )
  await c.query(
    'insert into core_role_permissions(role_id,permission_id) values($1,$2) on conflict do nothing',
    [role_id, permission_id],
  )
  await c.query(
    "insert into core_user_roles(user_id,role_id) select $1,$2 where not exists(select from core_user_roles where user_id=$1 and role_id=$2 and status='ACTIVE' and scope_entity_id is null and expires_at is null)",
    [user_id, role_id],
  )
  await c.query(
    "insert into core_roles(role_key,role_name,module_scope) values('EVENT_STAFF','Event operator','EVENT') on conflict do nothing",
  )
})
console.log('Administrator provisioned')
