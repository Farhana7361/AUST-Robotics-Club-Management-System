import { Router } from 'express'
import { checkDbHealth } from '../shared-features/backend/database/db.js'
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

// Administration module routes
router.use('/administration', panelRoutes)
router.use('/administration', membershipRoutes)
router.use('/administration', certificateRoutes) // Task 6: Executive Panel Certificates

export default router
