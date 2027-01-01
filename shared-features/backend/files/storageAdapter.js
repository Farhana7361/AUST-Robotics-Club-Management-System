import env from '../../../server/config/env.js'
import { AppError } from '../utils/errors.js'
import localStorageAdapter from './localStorageAdapter.js'

/**
 * Pluggable storage adapter selector.
 * Currently ships with LOCAL disk adapter for dev/self-hosted deployments.
 * Cloud adapters (S3/R2/Cloudinary) can be registered here later without
 * changing callers or infra_files schema.
 */
export function getStorageAdapter(provider = env.storage.provider) {
  const key = String(provider || 'LOCAL').toUpperCase()
  if (key === 'LOCAL') return localStorageAdapter
  throw new AppError(`Storage provider "${key}" is not configured.`, 500, null, 'STORAGE_PROVIDER_UNSUPPORTED')
}
