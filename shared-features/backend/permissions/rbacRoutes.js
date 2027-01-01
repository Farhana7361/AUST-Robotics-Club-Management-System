import { Router } from 'express'
import { requireAuth } from '../auth/authMiddleware.js'
import { requirePermission } from './rbacMiddleware.js'
import * as rbacController from './rbacController.js'

const router = Router()

router.use(requireAuth)

router.get('/roles', requirePermission('rbac.manage'), rbacController.listRoles)
router.get('/roles/:id', requirePermission('rbac.manage'), rbacController.getRole)
router.post('/roles', requirePermission('rbac.manage'), rbacController.createRole)
router.patch('/roles/:id', requirePermission('rbac.manage'), rbacController.updateRole)
router.put('/roles/:id/permissions', requirePermission('rbac.manage'), rbacController.setRolePermissions)

router.post('/permissions', requirePermission('rbac.manage'), rbacController.createPermission)

router.get('/assignments', requirePermission('rbac.manage'), rbacController.listAssignments)
router.post('/assignments', requirePermission('rbac.manage'), rbacController.assignRole)
router.patch('/assignments/:id/status', requirePermission('rbac.manage'), rbacController.updateAssignmentStatus)

export default router
