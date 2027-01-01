import { Router } from 'express'
import { checkDbHealth } from '../shared-features/backend/database/db.js'

import authRoutes from '../shared-features/backend/auth/authRoutes.js'
import userRoutes from '../shared-features/backend/users/userRoutes.js'
import memberRoutes from '../shared-features/backend/members/memberRoutes.js'
import rbacRoutes from '../shared-features/backend/permissions/rbacRoutes.js'
import fileRoutes from '../shared-features/backend/files/fileRoutes.js'
import documentRoutes from '../shared-features/backend/documents/documentRoutes.js'
import emailRoutes from '../shared-features/backend/email/emailRoutes.js'
import auditRoutes from '../shared-features/backend/audit/auditRoutes.js'

import panelRoutes from '../administration/backend/routes/panelRoutes.js'
import membershipRoutes from '../administration/backend/routes/membershipRoutes.js'
import certificateRoutes from '../administration/backend/routes/certificateRoutes.js'

const router = Router()

router.get('/health', async (_req, res) => {
  try {
    const db = await checkDbHealth()
    return res.status(200).json({ status: 'ok', database: db })
  } catch {
    return res.status(503).json({ status: 'degraded', database: { ok: false } })
  }
})

// Shared / Core infrastructure routes
router.use('/auth', authRoutes)
router.use('/users', userRoutes)
router.use('/members', memberRoutes)
router.use('/rbac', rbacRoutes)
router.use('/files', fileRoutes)
router.use('/documents', documentRoutes)
router.use('/email', emailRoutes)
router.use('/audit-logs', auditRoutes)

// Administration module routes
router.use('/administration', panelRoutes)
router.use('/administration', membershipRoutes)
router.use('/administration', certificateRoutes) // Task 6: Executive Panel Certificates

export default router
