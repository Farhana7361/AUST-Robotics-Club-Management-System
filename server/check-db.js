import pool from '../shared-features/backend/database/db.js'
import { verifySchema } from './schema.js'
try {
  console.log('Database connected. Required schema verified.', await verifySchema(pool))
} catch (e) {
  console.error(e.message.startsWith('Schema mismatch') ? e.message : e.code || 'Database check failed')
  process.exitCode = 1
} finally {
  await pool.end()
}
