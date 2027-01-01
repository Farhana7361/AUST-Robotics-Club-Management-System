import fs from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import path from 'node:path'
import env from '../../../server/config/env.js'
import { AppError } from '../utils/errors.js'

function resolveSafePath(storageKey) {
  const baseDir = path.resolve(env.storage.localDir)
  const target = path.resolve(baseDir, storageKey)
  if (!target.startsWith(baseDir + path.sep)) {
    throw new AppError('Invalid storage key.', 400, null, 'INVALID_STORAGE_KEY')
  }
  return target
}

const localStorageAdapter = {
  provider: 'LOCAL',

  async save({ storageKey, buffer }) {
    const filePath = resolveSafePath(storageKey)
    await fs.mkdir(path.dirname(filePath), { recursive: true })
    await fs.writeFile(filePath, buffer)
    return {
      storageKey,
      publicUrl: null,
    }
  },

  async getStream(storageKey) {
    const filePath = resolveSafePath(storageKey)
    try {
      await fs.access(filePath)
    } catch {
      throw new AppError('Stored file content not found on disk.', 404, null, 'FILE_CONTENT_MISSING')
    }
    return createReadStream(filePath)
  },

  async remove(storageKey) {
    const filePath = resolveSafePath(storageKey)
    try {
      await fs.unlink(filePath)
    } catch {
      // Ignore missing physical file during soft-delete cleanup
    }
  },
}

export default localStorageAdapter
