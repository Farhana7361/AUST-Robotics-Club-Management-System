import test from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyPassword, signAuthToken, verifyAuthToken } from '../shared-features/backend/auth/password.js'
import { requirePermission, requireRole, requireAnyPermission } from '../shared-features/backend/permissions/rbacMiddleware.js'

function invokeMiddleware(mw, req) {
  return new Promise((resolve) => {
    mw(req, {}, (err) => resolve(err || null))
  })
}

test('hashPassword and verifyPassword work correctly', async () => {
  const hash = await hashPassword('SuperSecret#123')
  assert.notEqual(hash, 'SuperSecret#123')
  assert.equal(await verifyPassword('SuperSecret#123', hash), true)
  assert.equal(await verifyPassword('wrong', hash), false)
  assert.equal(await verifyPassword('anything', null), false)
})

test('signAuthToken and verifyAuthToken round-trip claims', () => {
  const token = signAuthToken({ sub: 99, email: 'test@aust.edu' })
  const decoded = verifyAuthToken(token)
  assert.equal(decoded.sub, 99)
  assert.equal(decoded.email, 'test@aust.edu')
})

test('requireRole enforces role membership and allows SUPER_ADMIN', async () => {
  assert.equal((await invokeMiddleware(requireRole('ADMIN'), {})).status, 401)
  assert.equal((await invokeMiddleware(requireRole('ADMIN'), { user: { roles: ['MEMBER'] } })).status, 403)
  assert.equal(await invokeMiddleware(requireRole('ADMIN'), { user: { roles: ['ADMIN'] } }), null)
  assert.equal(await invokeMiddleware(requireRole('EVENT_MANAGER'), { user: { roles: ['SUPER_ADMIN'] } }), null)
})

test('requirePermission and requireAnyPermission enforce permissions', async () => {
  const req = { user: { roles: ['EVENT_STAFF'], permissions: ['event.qr.operate'] } }
  assert.equal(await invokeMiddleware(requirePermission('event.qr.operate'), req), null)
  assert.equal((await invokeMiddleware(requirePermission('audit.read'), req)).status, 403)
  assert.equal(await invokeMiddleware(requireAnyPermission(['audit.read', 'event.qr.operate']), req), null)
  assert.equal((await invokeMiddleware(requireAnyPermission(['audit.read', 'rbac.manage']), req)).status, 403)
})
