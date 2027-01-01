import { Router } from 'express'
import { requireAuth } from '../../../shared-features/backend/auth/authMiddleware.js'
import { requireAnyPermission, requirePermission } from '../../../shared-features/backend/permissions/rbacMiddleware.js'
import * as membershipController from '../controllers/membershipController.js'

const router = Router()

const canManageMemberships = [requireAuth, requirePermission('admin.memberships.manage')]
const canReadMembers = [requireAuth, requireAnyPermission(['admin.memberships.manage', 'members.read'])]

// ── Read endpoints (RBAC enforced) ───────────────────────────────────────────
router.get('/members', ...canReadMembers, membershipController.listMembers)
router.get('/panel-memberships/term/:termId', ...canManageMemberships, membershipController.getByTerm)
router.get('/panel-memberships/member/:memberId', ...canManageMemberships, membershipController.getHistoryByMember)
router.get('/panel-memberships/:id', ...canManageMemberships, membershipController.getById)

// ── Mutation endpoints (RBAC enforced) ───────────────────────────────────────
router.post('/panel-memberships', ...canManageMemberships, membershipController.assign)
router.patch('/panel-memberships/:id/end', ...canManageMemberships, membershipController.endMembership)
router.patch('/panel-memberships/:id/void', ...canManageMemberships, membershipController.voidMembership)

export default router
