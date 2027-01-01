import { AppError } from '../utils/errors.js'
import * as fileService from './fileService.js'

export async function list(req, res, next) {
  try {
    const result = await fileService.listFiles(req.query)
    return res.status(200).json(result)
  } catch (err) {
    return next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await fileService.getFileRecord(req.params.id ?? req.params.file)
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function upload(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('No file provided. Attach a file under the "file" field.', 400, null, 'MISSING_FILE')
    }
    const data = await fileService.storeBufferAsFile(
      {
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        folder: req.body?.folder || 'uploads',
        metadata: req.body?.category ? { category: String(req.body.category) } : null,
      },
      { req },
    )
    return res.status(201).json({ data, message: 'File uploaded successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function download(req, res, next) {
  try {
    const { file, stream } = await fileService.getFileDownloadStream(req.params.id)
    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${String(file.original_name).replace(/["\r\n]/g, '')}"`,
    )
    stream.on('error', (err) => next(err))
    return stream.pipe(res)
  } catch (err) {
    return next(err)
  }
}

export async function remove(req, res, next) {
  try {
    const data = await fileService.softDeleteFile(req.params.id, req)
    return res.status(200).json({ data, message: 'File marked as deleted.' })
  } catch (err) {
    return next(err)
  }
}
