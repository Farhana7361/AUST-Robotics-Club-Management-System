import pg from 'pg'
import env from '../../../server/config/env.js'
pg.types.setTypeParser(1082, (value) => value)
pg.types.setTypeParser(20, (value) => (Number.isSafeInteger(Number(value)) ? Number(value) : value))
const url = new URL(env.databaseUrl)
const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
if (!local) url.searchParams.set('sslmode', 'verify-full')
const pool = new pg.Pool({
  connectionString: url.href,
  enableChannelBinding: true,
  connectionTimeoutMillis: 10000,
  max: 10,
})
pool.on('error', (e) => console.error('Database connection lost', e.code))
export const query = (sql, args) => pool.query(sql, args)
export async function transaction(fn) {
  const c = await pool.connect()
  try {
    await c.query('BEGIN')
    const value = await fn(c)
    await c.query('COMMIT')
    return value
  } catch (e) {
    await c.query('ROLLBACK')
    throw e
  } finally {
    c.release()
  }
}
export default pool
