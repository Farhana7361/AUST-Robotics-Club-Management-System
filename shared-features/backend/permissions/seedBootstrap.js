/**
 * Manual idempotent seed script for RBAC roles/permissions and optional
 * bootstrap SUPER_ADMIN account.
 *
 * DO NOT run automatically in CI/server startup. Run manually after review:
 *   node shared-features/backend/permissions/seedBootstrap.js
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { query, withTransaction, closePool } from '../database/db.js'
import { hashPassword } from '../auth/password.js'
import { normalizeEmail } from '../utils/email.js'

dotenv.config()

const __dirname = path.dirname(fileURLToPath(import.meta.url))

async function run() {
  const seedSqlPath = path.resolve(__dirname, '../../../database/seeds/shared_rbac_seed.sql')
  const sql = await fs.readFile(seedSqlPath, 'utf8')
  await query(sql)
  console.log('[seed] Baseline roles and permissions ensured.')

  const email = normalizeEmail(process.env.BOOTSTRAP_ADMIN_EMAIL)
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD
  const fullName = (process.env.BOOTSTRAP_ADMIN_NAME || 'AUSTRC System Admin').trim()

  if (!email || !password) {
    console.log('[seed] BOOTSTRAP_ADMIN_EMAIL / BOOTSTRAP_ADMIN_PASSWORD not set; skipping admin account creation.')
    return
  }

  await withTransaction(async (client) => {
    let userRes = await client.query('SELECT user_id FROM core_users WHERE LOWER(email) = LOWER($1)', [email])
    let userId = userRes.rows[0]?.user_id

    if (!userId) {
      const passwordHash = await hashPassword(password)
      const inserted = await client.query(
        `INSERT INTO core_users (email, password_hash, auth_provider, status)
         VALUES ($1, $2, 'LOCAL', 'ACTIVE')
         RETURNING user_id`,
        [email, passwordHash],
      )
      userId = inserted.rows[0].user_id
      await client.query(
        `INSERT INTO core_user_profiles (user_id, full_name) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING`,
        [userId, fullName],
      )
      console.log(`[seed] Created bootstrap admin user ${email} (id=${userId}).`)
    } else {
      console.log(`[seed] Bootstrap admin user ${email} already exists (id=${userId}).`)
    }

    const roleRes = await client.query(`SELECT role_id FROM core_roles WHERE role_key = 'SUPER_ADMIN'`)
    const roleId = roleRes.rows[0]?.role_id
    if (roleId) {
      const exists = await client.query(
        `SELECT user_role_id FROM core_user_roles
         WHERE user_id = $1 AND role_id = $2
           AND scope_module IS NULL AND scope_entity_id IS NULL
         LIMIT 1`,
        [userId, roleId],
      )
      if (!exists.rows.length) {
        await client.query(
          `INSERT INTO core_user_roles (user_id, role_id, status) VALUES ($1, $2, 'ACTIVE')`,
          [userId, roleId],
        )
        console.log('[seed] Assigned SUPER_ADMIN role to bootstrap admin.')
      }
    }
  })
}

run()
  .catch((err) => {
    console.error('[seed] Failed:', err.message)
    process.exitCode = 1
  })
  .finally(async () => {
    await closePool()
  })
