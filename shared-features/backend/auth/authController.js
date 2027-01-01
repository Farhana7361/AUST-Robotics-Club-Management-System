import env from '../../../server/config/env.js'
import { logAudit } from '../audit/auditService.js'
import { clearClubSessionCookie, deleteClubSession } from './clubSession.js'
import { clearAuthCookieOptions, getAuthCookieOptions } from './password.js'
import * as authService from './authService.js'

export async function register(req, res, next) {
  try {
    const { user, token } = await authService.register(req.body, req)
    res.cookie(env.auth.cookieName, token, getAuthCookieOptions())
    return res.status(201).json({ data: { user }, message: 'Account created successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function login(req, res, next) {
  try {
    const { user, token } = await authService.login(req.body, req)
    res.cookie(env.auth.cookieName, token, getAuthCookieOptions())
    return res.status(200).json({ data: { user }, message: 'Signed in successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function logout(req, res, next) {
  try {
    if (req.user?.user_id) {
      await logAudit({
        req,
        actorUserId: req.user.user_id,
        moduleName: 'SHARED',
        entityType: 'core_users',
        entityId: req.user.user_id,
        action: 'USER_LOGOUT',
      })
    }
    deleteClubSession(req)
    clearClubSessionCookie(res)
    res.clearCookie(env.auth.cookieName, clearAuthCookieOptions())
    return res.status(200).json({ message: 'Signed out successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function me(req, res) {
  return res.status(200).json({ data: { user: req.user } })
}

export async function updateProfile(req, res, next) {
  try {
    const user = await authService.updateOwnProfile(req.user.user_id, req.body, req)
    return res.status(200).json({ data: { user }, message: 'Profile updated successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function changePassword(req, res, next) {
  try {
    await authService.changeOwnPassword(req.user.user_id, req.body, req)
    return res.status(200).json({ message: 'Password updated successfully.' })
  } catch (err) {
    return next(err)
  }
}
