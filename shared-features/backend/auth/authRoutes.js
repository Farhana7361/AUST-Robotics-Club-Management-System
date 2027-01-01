import { Router } from 'express'
import { createRateLimiter } from '../middleware/rateLimit.js'
import { optionalAuth, requireAuth } from './authMiddleware.js'
import * as authController from './authController.js'

const router = Router()

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
})

router.post('/register', authLimiter, authController.register)
router.post('/login', authLimiter, authController.login)
router.post('/logout', optionalAuth, authController.logout)
router.get('/me', requireAuth, authController.me)
router.patch('/profile', requireAuth, authController.updateProfile)
router.patch('/password', requireAuth, authController.changePassword)

export default router
