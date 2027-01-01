import { Router } from 'express'
import { requireAuth } from '../auth/authMiddleware.js'
import { requirePermission } from '../permissions/rbacMiddleware.js'
import * as auditController from './auditController.js'

const router = Router()

router.use(requireAuth)
router.get('/', requirePermission('audit.read'), auditController.list)

export default router
