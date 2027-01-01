import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import express from 'express'
import env from '../server/config/env.js'
import pool from '../shared-features/backend/database/db.js'
import { download } from '../shared-features/backend/documents/documentController.js'
import { generatePdfBuffer } from '../shared-features/backend/documents/pdfGenerator.js'

test('generated document download streams the PDF with its filename', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'austrc-pdf-'))
  const previousDirectory = env.storage.localDir
  env.storage.localDir = directory
  t.after(async () => {
    env.storage.localDir = previousDirectory
    await rm(directory, { recursive: true, force: true })
  })

  const filename = 'ZZTEST-certificate.pdf'
  const pdf = await generatePdfBuffer({ title: 'ZZTEST Certificate' })
  await writeFile(path.join(directory, filename), pdf)
  t.mock.method(pool, 'query', async (sql) => {
    if (sql.includes('FROM infra_generated_documents gd')) {
      return { rows: [{ file_id: 1 }] }
    }
    if (sql.includes('FROM infra_files f')) {
      return { rows: [{
        file_id: 1,
        original_name: filename,
        storage_provider: 'LOCAL',
        storage_key: filename,
        mime_type: 'application/pdf',
        status: 'ACTIVE',
      }] }
    }
    throw new Error('Unexpected query in download test')
  })

  const app = express()
  app.get('/download/:id', download)
  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err)
    return res.sendStatus(500)
  })
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  t.after(() => new Promise((resolve) => server.close(resolve)))

  const response = await fetch(`http://127.0.0.1:${server.address().port}/download/1`)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/pdf')
  assert.equal(response.headers.get('content-disposition'), `attachment; filename="${filename}"`)
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf)
})
