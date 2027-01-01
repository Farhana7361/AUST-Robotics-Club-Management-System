import dotenv from 'dotenv'

dotenv.config()

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === '') return fallback
  return ['true', '1', 'yes', 'on'].includes(String(value).trim().toLowerCase())
}

function parseInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

const nodeEnv = process.env.NODE_ENV || 'development'

const env = {
  port: parseInteger(process.env.PORT, 5000),
  nodeEnv,
  isProduction: nodeEnv === 'production',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL,

  auth: {
    jwtSecret: process.env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'dev-insecure-jwt-secret-change-in-env'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    cookieName: process.env.AUTH_COOKIE_NAME || 'austrc_token',
    cookieSecure: parseBoolean(process.env.AUTH_COOKIE_SECURE, nodeEnv === 'production'),
    allowSelfRegistration: parseBoolean(process.env.ALLOW_SELF_REGISTRATION, true),
  },

  storage: {
    provider: (process.env.STORAGE_PROVIDER || 'LOCAL').toUpperCase(),
    localDir: process.env.STORAGE_LOCAL_DIR || './uploads',
    maxUploadSizeBytes: parseInteger(process.env.MAX_UPLOAD_SIZE_MB, 10) * 1024 * 1024,
  },

  email: {
    provider: (process.env.EMAIL_PROVIDER || 'SMTP').toUpperCase(),
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: parseInteger(process.env.SMTP_PORT, 587),
    smtpSecure: parseBoolean(process.env.SMTP_SECURE, false),
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    fromAddress: process.env.EMAIL_FROM_ADDRESS || 'no-reply@austrc.local',
    fromName: process.env.EMAIL_FROM_NAME || 'AUSTRC Management System',
    maxRetries: parseInteger(process.env.EMAIL_MAX_RETRIES, 3),
  },

  documents: {
    defaultIssuer: process.env.DOCUMENT_DEFAULT_ISSUER || 'AUST Robotics Club',
  },
}

export default env
