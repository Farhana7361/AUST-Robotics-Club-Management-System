import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import routes from './routes.js'
import env from './config/env.js'
import { requestContext } from '../shared-features/backend/middleware/requestContext.js'
import { notFoundHandler } from '../shared-features/backend/middleware/notFound.js'
import { errorHandler } from '../shared-features/backend/middleware/errorHandler.js'

const app = express()

app.disable('x-powered-by')
app.set('trust proxy', 1)

// Minimal hardening headers without adding extra dependencies.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  next()
})

app.use(cors({ origin: env.clientUrl, credentials: true }))
app.use(cookieParser())
app.use(express.json({ limit: '2mb' }))
app.use(express.urlencoded({ extended: true, limit: '2mb' }))
app.use(requestContext)

app.use('/api', routes)

app.use(notFoundHandler)
app.use(errorHandler)

export default app
