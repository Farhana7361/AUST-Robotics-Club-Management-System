import * as documentService from './documentService.js'

export async function listTemplates(req, res, next) {
  try {
    const data = await documentService.listTemplates(req.query)
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function createTemplate(req, res, next) {
  try {
    const data = await documentService.createTemplate(req.body, req)
    return res.status(201).json({ data, message: 'Document template created.' })
  } catch (err) {
    return next(err)
  }
}

export async function listGenerated(req, res, next) {
  try {
    const result = await documentService.listGeneratedDocuments(req.query)
    return res.status(200).json(result)
  } catch (err) {
    return next(err)
  }
}

export async function generate(req, res, next) {
  try {
    const data = await documentService.generateDocument(req.body, { req })
    return res.status(201).json({ data, message: 'Document generated successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function download(req, res, next) {
  try {
    const { file, stream } = await documentService.getGeneratedDocumentDownload(req.params.id)
    res.setHeader('Content-Type', file.mime_type || 'application/pdf')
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
