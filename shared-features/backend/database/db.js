import pg from 'pg'
import env from '../../../server/config/env.js'

const { Pool } = pg

// Return PostgreSQL BIGINT (20) as JS Number and DATE (1082) as raw YYYY-MM-DD string.
pg.types.setTypeParser(20, (value) => (value === null ? null : Number(value)))
pg.types.setTypeParser(1082, (value) => value)

const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: env.databaseUrl && !env.databaseUrl.includes('localhost') ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
})

pool.on('error', (err) => {
  console.error('[db] Unexpected idle client error:', err.message)
})

/**
 * Execute a parameterized query on the shared pool.
 * @param {string} text
 * @param {Array<unknown>} [params]
 */
export async function query(text, params) {
  return pool.query(text, params)
}

/**
 * Run a callback inside a single PostgreSQL transaction.
 * Automatically commits on success and rolls back on failure.
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} callback
 * @returns {Promise<T>}
 */
export async function withTransaction(callback) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await callback(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackErr) {
      console.error('[db] Rollback failed:', rollbackErr.message)
    }
    throw err
  } finally {
    client.release()
  }
}

/**
 * Verify database connectivity without exposing credentials.
 */
export async function checkDbHealth() {
  const start = Date.now()
  await pool.query('SELECT 1')
  return { ok: true, latencyMs: Date.now() - start }
}

/**
 * Gracefully close the connection pool.
 */
export async function closePool() {
  await pool.end()
}

export default pool
