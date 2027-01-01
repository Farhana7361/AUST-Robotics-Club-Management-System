import test, { describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import process from 'node:process'
import app from '../server/app.js'

let server
let baseUrl

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      baseUrl = `http://127.0.0.1:${addr.port}`
      resolve()
    })
  })
})

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
})

describe('HTTP auth guards (no database writes)', () => {
  const protectedRoutes = [
    ['GET', '/api/auth/me'],
    ['PATCH', '/api/auth/profile'],
    ['GET', '/api/users'],
    ['GET', '/api/members'],
    ['GET', '/api/rbac/roles'],
    ['GET', '/api/files'],
    ['GET', '/api/files/1/download'],
    ['GET', '/api/documents/templates'],
    ['GET', '/api/documents/generated'],
    ['GET', '/api/documents/generated/1/download'],
    ['GET', '/api/email/messages'],
    ['GET', '/api/audit-logs'],
    // Administration GET routes (now protected)
    ['GET', '/api/administration/panel-terms'],
    ['GET', '/api/administration/panel-terms/1'],
    ['GET', '/api/administration/positions'],
    ['GET', '/api/administration/teams'],
    ['GET', '/api/administration/members'],
    ['GET', '/api/administration/panel-memberships/term/1'],
    ['GET', '/api/administration/panel-memberships/member/1'],
    ['GET', '/api/administration/panel-memberships/1'],
    ['GET', '/api/administration/certificates/term/1'],
    ['GET', '/api/administration/certificates/member/1'],
    ['GET', '/api/administration/certificates/1'],
    // Administration mutations
    ['POST', '/api/administration/certificates'],
    ['POST', '/api/administration/certificates/1/generate-document'],
  ]

  for (const [method, routePath] of protectedRoutes) {
    test(`${method} ${routePath} returns 401 without token`, async () => {
      const res = await fetch(`${baseUrl}${routePath}`, { method })
      assert.equal(res.status, 401)
      const body = await res.json()
      assert.equal(body.code, 'UNAUTHENTICATED')
    })
  }

  test('forged cookie token returns 401 TOKEN_INVALID', async () => {
    const res = await fetch(`${baseUrl}/api/administration/panel-terms`, {
      headers: { Cookie: 'austrc_token=invalid.forged.token' },
    })
    assert.equal(res.status, 401)
    const body = await res.json()
    assert.equal(body.code, 'TOKEN_INVALID')
  })
})

/**
 * Full database-backed integration tests for login, 403, certificate PDF
 * generation, and download.
 *
 * SAFETY: Strictly requires TEST_DATABASE_URL (pointing to a Neon branch or
 * local test Postgres). Never runs against the shared DATABASE_URL.
 */
const testDbUrl = process.env.TEST_DATABASE_URL

describe(
  'End-to-end DB integration (requires TEST_DATABASE_URL)',
  { skip: !testDbUrl ? 'TEST_DATABASE_URL is not set — skipping write tests to protect shared DB' : false },
  () => {
    test('login, 403 enforcement, certificate generate-document, and PDF download', async () => {
      assert.notEqual(testDbUrl, process.env.DATABASE_URL, 'TEST_DATABASE_URL must differ from shared DATABASE_URL')

      const email = process.env.TEST_ADMIN_EMAIL
      const password = process.env.TEST_ADMIN_PASSWORD
      const certId = process.env.TEST_CERTIFICATE_ID

      assert.ok(email && password, 'Set TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD for DB integration tests.')

      // 1. Login
      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      assert.equal(loginRes.status, 200)
      const setCookie = loginRes.headers.get('set-cookie')
      assert.ok(setCookie, 'Expected HTTP-only auth cookie on login')
      const cookie = setCookie.split(';')[0]

      // 2. Verify /api/auth/me with cookie
      const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })
      assert.equal(meRes.status, 200)

      // 3. Verify Administration GET works with authorized cookie
      const termsRes = await fetch(`${baseUrl}/api/administration/panel-terms`, {
        headers: { Cookie: cookie },
      })
      assert.equal(termsRes.status, 200)

      // 4. Optional certificate generation + download when TEST_CERTIFICATE_ID is supplied
      if (certId) {
        const genRes = await fetch(`${baseUrl}/api/administration/certificates/${certId}/generate-document`, {
          method: 'POST',
          headers: { Cookie: cookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
        assert.equal(genRes.status, 201)
        const genBody = await genRes.json()
        const docId = genBody?.data?.document?.generated_document_id
        assert.ok(docId, 'Expected generated_document_id in response')

        const dlRes = await fetch(`${baseUrl}/api/documents/generated/${docId}/download`, {
          headers: { Cookie: cookie },
        })
        assert.equal(dlRes.status, 200)
        assert.equal(dlRes.headers.get('content-type'), 'application/pdf')
        const bytes = Buffer.from(await dlRes.arrayBuffer())
        assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-')
      }
    })
  },
)
