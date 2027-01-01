import { Router } from 'express'
import { requireAuth } from '../auth/authMiddleware.js'
import { requirePermission } from '../permissions/rbacMiddleware.js'
import * as emailController from './emailController.js'

const router = Router()

router.use(requireAuth)

router.get('/templates', requirePermission('email.read'), emailController.listTemplates)
router.post('/templates', requirePermission('email.manage'), emailController.createTemplate)

router.get('/messages', requirePermission('email.read'), emailController.listMessages)
router.get('/messages/:id', requirePermission('email.read'), emailController.getMessage)
router.post('/messages', requirePermission('email.send'), emailController.sendMessage)
router.post('/messages/:id/retry', requirePermission('email.send'), emailController.retryMessage)

export default router
