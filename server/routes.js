import settings from '../shared-features/backend/settings.js'
import { Router } from 'express'
import pool from '../shared-features/backend/database/db.js'
import { mountAuth } from '../shared-features/backend/auth.js'
import { action, manager, rows, wrap, id, str } from '../shared-features/backend/workflow.js'
import { download, saveFile } from '../shared-features/backend/delivery.js'
import events from '../event-management/backend/routes/eventRoutes.js'
import journey from '../event-management/backend/routes/journey.js'
import panel from '../administration/backend/routes/panelRoutes.js'
import memberships from '../administration/backend/routes/membershipRoutes.js'
import certificates from '../administration/backend/routes/certificateRoutes.js'
import forms from '../administration/backend/routes/forms.js'
import tasks, { taskFile } from '../administration/backend/routes/tasks.js'
const router = Router()
router.get(
  '/health',
  wrap(async (req, res) => {
    await pool.query('select 1')
    res.json({ status: 'ok' })
  }),
)
mountAuth(router)
// The original module controllers predate action(). Record their successful writes
// without capturing answers, passwords, QR tokens or request bodies.
router.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const module = req.path.startsWith('/events/') || req.path === '/events' ? 'EVENT' : 'ADMINISTRATION'
    res.once('finish', () => {
      if (res.statusCode >= 300 || res.locals.audited || !req.route) return
      pool
        .query(
          'insert into infra_audit_logs(actor_user_id,module_name,entity_type,action) values($1,$2,$3,$4)',
          [req.user.user_id, module, String(req.route.path).slice(0, 100), req.method],
        )
        .catch((e) => console.error('Audit write failed', e.code))
    })
  }
  next()
})
router.use('/settings', settings)
router.post(
  '/files',
  action('SHARED', async (c, u, b) => ({
    file_id: await saveFile(c, u.user_id, str(b.name, 240), Buffer.from(str(b.data, 7100000), 'base64')),
  })),
)
router.get(
  '/files/:file',
  wrap(async (req, res, next) => {
    const file = id(req.params.file),
      u = req.user
    req.canDownload =
      u.admin ||
      (await taskFile(pool, u, file)) ||
      (
        await rows(
          pool,
          `select from infra_generated_documents d join evt_certificates cert using(generated_document_id) join evt_certificate_eligibility el using(eligibility_id) join evt_registrations r using(registration_id) join evt_participants p using(participant_id) where d.file_id=$1 and p.user_id=$2 and cert.status in ('AVAILABLE','DELIVERED') and el.eligible`,
          file,
          u.user_id,
        )
      ).length ||
      (
        await rows(
          pool,
          `select from infra_generated_documents d join adm_member_certificates mc using(generated_document_id) join adm_panel_memberships pm using(panel_membership_id) join core_members m using(member_id) where file_id=$1 and m.user_id=$2 and mc.status in ('AVAILABLE','DELIVERED') and pm.status<>'VOID'`,
          file,
          u.user_id,
        )
      ).length
    next()
  }),
  download,
)
router.get(
  '/awards',
  action('ADMINISTRATION', (c, u) =>
    rows(
      c,
      `select mc.certificate_number,mc.term_snapshot,mc.position_snapshot,mc.member_name_snapshot,d.file_id from adm_member_certificates mc join adm_panel_memberships pm using(panel_membership_id) join core_members m using(member_id) join infra_generated_documents d using(generated_document_id) where ($1 or m.user_id=$2) and mc.status in ('AVAILABLE','DELIVERED') and pm.status<>'VOID'`,
      u.admin,
      u.user_id,
    ),
  ),
)
router.use('/journey', journey)
router.use(
  '/events',
  (req, res, next) => {
    if (
      (req.method === 'GET' && /^\/\d+\/registration-form\/public$/.test(req.path)) ||
      (req.method === 'POST' && /^\/\d+\/registrations$/.test(req.path))
    )
      return next()
    return manager(req, res, next)
  },
  events,
)
router.use('/administration', forms, tasks, manager, panel, memberships, certificates)
router.use((req, res) => res.status(404).json({ error: 'Unknown route' }))
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  const status =
    err.statusCode || err.status || (err.code === '23505' ? 409 : /^(22|23)/.test(err.code) ? 400 : 500)
  if (status >= 500)
    console.error('API failure', process.env.CLUB_TEST_DATABASE ? err.message : err.code || err.name)
  res.status(status).json({
    error:
      status >= 500
        ? 'Service unavailable'
        : err.code === '23505'
          ? 'Record already exists'
          : err.code
            ? 'Invalid or conflicting data'
            : err.message,
  })
})
export default router
