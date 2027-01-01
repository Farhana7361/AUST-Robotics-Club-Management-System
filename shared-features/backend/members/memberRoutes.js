import { Router } from 'express'
import { requireAuth } from '../auth/authMiddleware.js'
import { requirePermission } from '../permissions/rbacMiddleware.js'
import * as memberController from './memberController.js'

const router = Router()

router.use(requireAuth)

router.get('/', requirePermission('members.read'), memberController.list)
router.get('/:id', requirePermission('members.read'), memberController.getById)
router.post('/', requirePermission('members.manage'), memberController.create)
router.patch('/:id', requirePermission('members.manage'), memberController.update)

export default router
