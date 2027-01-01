import { transaction } from './database/db.js'
import { canManageAdministration } from './permissions/privileges.js'
export function check(ok, message = 'Invalid input', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { statusCode: status })
}
export function str(v, max = 200) {
  check(
    typeof v === 'string' && v.trim() && v.trim().length <= max,
    'Enter a value of up to ' + max + ' characters.',
  )
  return v.trim()
}
export function id(v) {
  check(/^[1-9]\d*$/.test(String(v)) && Number.isSafeInteger(Number(v)), 'Invalid identifier')
  return Number(v)
}
export const rows = async (c, sql, ...args) => (await c.query(sql, args)).rows
export async function one(c, sql, ...args) {
  const [row] = await rows(c, sql, ...args)
  check(row, 'Record unavailable', 404)
  return row
}
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
export const manager = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Sign in to continue' })
  return canManageAdministration(req.user)
    ? next()
    : res.status(403).json({ error: 'Administrator access required' })
}
export function action(module, fn) {
  return wrap(async (req, res) => {
    const data = await transaction(async (c) => {
      const value = await fn(c, req.user, req.body || {}, req.params)
      if (req.method !== 'GET')
        await c.query(
          'insert into infra_audit_logs(actor_user_id,module_name,entity_type,action) values($1,$2,$3,$4)',
          [req.user.user_id, module, req.route.path, req.method],
        )
      return value ?? { ok: true }
    })
    res.json(data)
  })
}
