import { Router } from 'express'
import { requireAuth } from '../auth/authMiddleware.js'
import { requirePermission } from '../permissions/rbacMiddleware.js'
import * as userController from './userController.js'

const router = Router()

router.use(requireAuth)

router.get('/', requirePermission('users.read'), userController.list)
router.get('/:id', requirePermission('users.read'), userController.getById)
router.post('/', requirePermission('users.manage'), userController.create)
router.patch('/:id/status', requirePermission('users.manage'), userController.updateStatus)

export default router
