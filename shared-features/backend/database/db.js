import pg from 'pg'
import env from '../../../server/config/env.js'

const { Pool } = pg

// Return PostgreSQL DATE (1082) as a raw YYYY-MM-DD string and BIGINT (20)
// as a JS Number when it is safely representable.
pg.types.setTypeParser(1082, (value) => value)
pg.types.setTypeParser(20, (value) =>
  value === null ? null : Number.isSafeInteger(Number(value)) ? Number(value) : value,
)

function buildPoolConfig() {
  const config = {
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    enableChannelBinding: true,
  }

  const raw = env.databaseUrl
  if (!raw) return config

  let url
  try {
    url = new URL(raw)
  } catch {
    return { ...config, connectionString: raw }
  }

  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (!local) url.searchParams.set('sslmode', 'verify-full')

  return { ...config, connectionString: url.href }
}

const pool = new Pool(buildPoolConfig())

pool.on('error', (err) => {
  console.error('[db] Unexpected idle client error:', err.code || err.message)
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
export async function transaction(callback) {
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
 * Alias kept for the shared-features naming convention.
 */
export const withTransaction = transaction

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
