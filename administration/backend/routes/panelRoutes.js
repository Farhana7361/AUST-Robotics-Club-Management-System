import { Router } from 'express'
import { requireAuth } from '../../../shared-features/backend/auth/authMiddleware.js'
import { requirePermission } from '../../../shared-features/backend/permissions/rbacMiddleware.js'
import * as panelTermController from '../controllers/panelTermController.js'
import * as positionController from '../controllers/positionController.js'
import * as teamController from '../controllers/teamController.js'

const router = Router()

const canManagePanels = [requireAuth, requirePermission('admin.panels.manage')]

// ── Panel Terms ─────────────────────────────────────────────────────────────
router.get('/panel-terms', ...canManagePanels, panelTermController.getAll)
router.get('/panel-terms/:id', ...canManagePanels, panelTermController.getById)

router.post('/panel-terms', ...canManagePanels, panelTermController.create)
router.patch('/panel-terms/:id', ...canManagePanels, panelTermController.update)
router.patch('/panel-terms/:id/archive', ...canManagePanels, panelTermController.archive)

// ── Positions ───────────────────────────────────────────────────────────────
router.get('/positions', ...canManagePanels, positionController.getAll)
router.get('/positions/:id', ...canManagePanels, positionController.getById)

router.post('/positions', ...canManagePanels, positionController.create)
router.patch('/positions/:id', ...canManagePanels, positionController.update)
router.patch('/positions/:id/status', ...canManagePanels, positionController.setStatus)

// ── Teams ───────────────────────────────────────────────────────────────────
router.get('/teams', ...canManagePanels, teamController.getAll)
router.get('/teams/:id', ...canManagePanels, teamController.getById)

router.post('/teams', ...canManagePanels, teamController.create)
router.patch('/teams/:id', ...canManagePanels, teamController.update)
router.patch('/teams/:id/status', ...canManagePanels, teamController.setStatus)

export default router
