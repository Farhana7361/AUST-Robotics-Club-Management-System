import { Router } from 'express'
import pool, { checkDbHealth } from '../shared-features/backend/database/db.js'
import { createClubAuthRouter } from '../shared-features/backend/auth.js'
import { requireAuth } from '../shared-features/backend/auth/authMiddleware.js'
import { requirePermission } from '../shared-features/backend/permissions/rbacMiddleware.js'
import { canManageEvents } from '../shared-features/backend/permissions/privileges.js'
import { action, rows, wrap, id, str } from '../shared-features/backend/workflow.js'
import { download, saveFile } from '../shared-features/backend/delivery.js'

import authRoutes from '../shared-features/backend/auth/authRoutes.js'
import userRoutes from '../shared-features/backend/users/userRoutes.js'
import memberRoutes from '../shared-features/backend/members/memberRoutes.js'
import rbacRoutes from '../shared-features/backend/permissions/rbacRoutes.js'
import fileRoutes from '../shared-features/backend/files/fileRoutes.js'
import * as fileController from '../shared-features/backend/files/fileController.js'
import documentRoutes from '../shared-features/backend/documents/documentRoutes.js'
import emailRoutes from '../shared-features/backend/email/emailRoutes.js'
import auditRoutes from '../shared-features/backend/audit/auditRoutes.js'

import events from '../event-management/backend/routes/eventRoutes.js'
import journey from '../event-management/backend/routes/journey.js'
import forms from '../administration/backend/routes/forms.js'
import tasks, { taskFile } from '../administration/backend/routes/tasks.js'
import panelRoutes from '../administration/backend/routes/panelRoutes.js'
import membershipRoutes from '../administration/backend/routes/membershipRoutes.js'
import certificateRoutes from '../administration/backend/routes/certificateRoutes.js'

const router = Router()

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

function isSharedFileMetadataRequest(req) {
  return (
    req.get('x-club-request') === '1' &&
    !String(req.get('accept') || '').toLowerCase().includes('text/html')
  )
}

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})

router.get('/health', async (_req, res) => {
  try {
    const db = await checkDbHealth()
    return res.status(200).json({ status: 'ok', database: db })
  } catch {
    return res.status(503).json({ status: 'degraded', database: { ok: false } })
  }
})

// Legacy club root auth endpoints: /login, /signup, /logout, /me
router.use(createClubAuthRouter())

// Shared / Core infrastructure routes
router.use('/auth', authRoutes)
router.use('/users', userRoutes)
router.use('/members', memberRoutes)
router.use('/rbac', rbacRoutes)
router.use('/documents', documentRoutes)
router.use('/email', emailRoutes)
router.use('/audit-logs', auditRoutes)

// Shared file upload/download/delete routes plus legacy base64 upload and
// direct download-compatible `/files/:file` endpoint.
router.post(
  '/files',
  requireAuth,
  onlyJsonOrClubHeader,
  action('SHARED', async (c, u, b) => ({
    file_id: await saveFile(
      c,
      u.user_id,
      str(b.name, 240),
      Buffer.from(str(b.data, 7100000), 'base64'),
    ),
  })),
)
router.get(
  '/files/:file',
  requireAuth,
  (req, res, next) => {
    if (!isSharedFileMetadataRequest(req)) return next()
    return requirePermission('files.read')(req, res, (err) => {
      if (err) return next(err)
      return fileController.getById(req, res, next)
    })
  },
  wrap(async (req, res, next) => {
    const file = id(req.params.file)
    const u = req.user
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
router.use('/files', fileRoutes)

// Legacy club workflow endpoints
router.get(
  '/awards',
  requireAuth,
  action('ADMINISTRATION', (c, u) =>
    rows(
      c,
      `select mc.certificate_number,mc.term_snapshot,mc.position_snapshot,mc.member_name_snapshot,d.file_id from adm_member_certificates mc join adm_panel_memberships pm using(panel_membership_id) join core_members m using(member_id) join infra_generated_documents d using(generated_document_id) where ($1 or m.user_id=$2) and mc.status in ('AVAILABLE','DELIVERED') and pm.status<>'VOID'`,
      u.admin,
      u.user_id,
    ),
  ),
)

router.use('/journey', requireAuth, onlyJsonOrClubHeader, journey)

router.use(
  '/events',
  requireAuth,
  onlyJsonOrClubHeader,
  (req, res, next) => {
    if (
      (req.method === 'GET' && /^\/\d+\/registration-form\/public$/.test(req.path)) ||
      (req.method === 'POST' && /^\/\d+\/registrations$/.test(req.path))
    )
      return next()
    if (!req.user) return res.status(401).json({ error: 'Sign in to continue' })
    return canManageEvents(req.user)
      ? next()
      : res.status(403).json({ error: 'Administrator access required' })
  },
  events,
)

// Administration: shared RBAC-guarded panel/membership/certificate routes and
// legacy club forms/tasks routes share the same authenticated user context.
router.use(
  '/administration',
  requireAuth,
  onlyJsonOrClubHeader,
  forms,
  tasks,
  panelRoutes,
  membershipRoutes,
  certificateRoutes,
)

export default router
