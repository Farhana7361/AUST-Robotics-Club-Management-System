import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { generatePdfBuffer } from '../shared-features/backend/documents/pdfGenerator.js'

test('generatePdfBuffer produces a valid non-empty PDF buffer', async () => {
  const buf = await generatePdfBuffer({
    title: 'Executive Panel Certificate',
    recipientName: 'Farhana Rahman',
    bodyLines: ['Served as Director during Executive Panel 2026-2027.'],
    certificateNumber: 'CERT-101-20270101',
    issuedDate: '2027-01-01',
  })
  assert.ok(Buffer.isBuffer(buf))
  assert.ok(buf.length > 500)
  assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-')
})
