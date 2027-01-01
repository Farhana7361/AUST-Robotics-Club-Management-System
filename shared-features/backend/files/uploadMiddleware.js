import multer from 'multer'
import env from '../../../server/config/env.js'
import { AppError } from '../utils/errors.js'

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.storage.maxUploadSizeBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new AppError(`Unsupported file type: ${file.mimetype}`, 415, null, 'UNSUPPORTED_MEDIA_TYPE'))
    }
  },
})

export function handleSingleUpload(fieldName = 'file') {
  const middleware = upload.single(fieldName)
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (!err) return next()
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError('Uploaded file exceeds maximum allowed size.', 413, null, 'FILE_TOO_LARGE'))
        }
        return next(new AppError(err.message, 400, null, 'UPLOAD_ERROR'))
      }
      return next(err)
    })
  }
}
