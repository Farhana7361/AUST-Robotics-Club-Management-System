import { schedule } from './jobs.js'
import app from './app.js'
import env from './config/env.js'
import { closePool } from '../shared-features/backend/database/db.js'

const server = app.listen(env.port, () => {
  console.log(`Server listening on port ${env.port} (${env.nodeEnv})`)
})

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Closing server gracefully...`)
  server.close(async () => {
    try {
      await closePool()
    } catch (err) {
      console.error('Error closing DB pool:', err.message)
    }
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
schedule()
