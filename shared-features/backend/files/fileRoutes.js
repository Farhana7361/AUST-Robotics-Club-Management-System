import { Router } from 'express'
import { requireAuth } from '../auth/authMiddleware.js'
import { requirePermission } from '../permissions/rbacMiddleware.js'
import { handleSingleUpload } from './uploadMiddleware.js'
import * as fileController from './fileController.js'

const router = Router()

router.use(requireAuth)

router.get('/', requirePermission('files.read'), fileController.list)
router.get('/:id', requirePermission('files.read'), fileController.getById)
router.get('/:id/download', requirePermission('files.read'), fileController.download)
router.post('/upload', requirePermission('files.upload'), handleSingleUpload('file'), fileController.upload)
router.delete('/:id', requirePermission('files.delete'), fileController.remove)

export default router
