import { Router } from 'express'
import { requireAuth } from '../../../shared-features/backend/auth/authMiddleware.js'
import { requirePermission } from '../../../shared-features/backend/permissions/rbacMiddleware.js'
import * as certificateController from '../controllers/certificateController.js'

const router = Router()

const canManageCertificates = [requireAuth, requirePermission('admin.certificates.manage')]

// ── Read endpoints (RBAC enforced) ───────────────────────────────────────────
router.get('/certificates/term/:termId', ...canManageCertificates, certificateController.getByTerm)
router.get('/certificates/member/:memberId', ...canManageCertificates, certificateController.getByMember)
router.get('/certificates/:id', ...canManageCertificates, certificateController.getById)

// ── Mutation endpoints (RBAC enforced) ───────────────────────────────────────
router.post('/certificates', ...canManageCertificates, certificateController.create)
router.patch('/certificates/:id/status', ...canManageCertificates, certificateController.updateStatus)
router.post('/certificates/:id/generate-document', ...canManageCertificates, certificateController.generateDocument)

export default router
