import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import routes from './routes.js'
import env from './config/env.js'

const app = express()

app.use(cors({ origin: env.clientUrl, credentials: true }))
app.use(express.json({ limit: '8mb' }))
app.use('/api', routes)

if (env.nodeEnv === 'production') {
  const dir = fileURLToPath(new URL('../dist/', import.meta.url))
  app.use(express.static(dir))
  app.get('*', (req, res) => res.sendFile('index.html', { root: dir }))
}
export default app
