import { Router } from 'express'
import { requireAuth } from '../auth/authMiddleware.js'
import { requirePermission } from '../permissions/rbacMiddleware.js'
import * as documentController from './documentController.js'

const router = Router()

router.use(requireAuth)

router.get('/templates', requirePermission('documents.read'), documentController.listTemplates)
router.post('/templates', requirePermission('documents.manage'), documentController.createTemplate)

router.get('/generated', requirePermission('documents.read'), documentController.listGenerated)
router.post('/generate', requirePermission('documents.generate'), documentController.generate)
router.get('/generated/:id/download', requirePermission('documents.read'), documentController.download)

export default router
