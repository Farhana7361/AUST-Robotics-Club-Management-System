import PDFDocument from 'pdfkit'
import env from '../../../server/config/env.js'

/**
 * Generate a styled AUSTRC certificate or formal document PDF buffer using pdfkit.
 * Pure JS — no headless browser required.
 *
 * @param {{
 *   title?: string,
 *   subtitle?: string,
 *   recipientName?: string,
 *   bodyLines?: string[],
 *   certificateNumber?: string,
 *   issuedDate?: string,
 *   issuer?: string,
 *   metadata?: Record<string, any>
 * }} options
 * @returns {Promise<Buffer>}
 */
export function generatePdfBuffer(options = {}) {
  const {
    title = 'Certificate of Appreciation',
    subtitle = env.documents.defaultIssuer,
    recipientName = '',
    bodyLines = [],
    certificateNumber = '',
    issuedDate = new Date().toISOString().slice(0, 10),
    issuer = env.documents.defaultIssuer,
  } = options

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 48, bottom: 48, left: 60, right: 60 },
      info: {
        Title: title,
        Author: issuer,
      },
    })

    const chunks = []
    doc.on('data', (chunk) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const pageWidth = doc.page.width
    const pageHeight = doc.page.height

    // Outer AUSTRC green border
    doc.save()
    doc.rect(22, 22, pageWidth - 44, pageHeight - 44).lineWidth(4).stroke('#006838')
    doc.rect(32, 32, pageWidth - 64, pageHeight - 64).lineWidth(1).stroke('#39B54A')
    doc.restore()

    // Header
    doc
      .fillColor('#006838')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text(subtitle.toUpperCase(), 60, 72, { align: 'center', characterSpacing: 2 })

    doc
      .moveDown(1.2)
      .fillColor('#111814')
      .font('Helvetica-Bold')
      .fontSize(34)
      .text(title, { align: 'center' })

    // Accent rule
    const center = pageWidth / 2
    doc
      .moveTo(center - 110, 195)
      .lineTo(center + 110, 195)
      .lineWidth(2)
      .strokeColor('#39B54A')
      .stroke()

    if (recipientName) {
      doc
        .fillColor('#4B5563')
        .font('Helvetica')
        .fontSize(13)
        .text('This is proudly presented to', 60, 218, { align: 'center' })

      doc
        .fillColor('#006838')
        .font('Helvetica-Bold')
        .fontSize(28)
        .text(recipientName, 60, 245, { align: 'center' })
    }

    // Body lines
    if (bodyLines.length > 0) {
      doc.fillColor('#1F2937').font('Helvetica').fontSize(14)
      let y = recipientName ? 305 : 225
      for (const line of bodyLines) {
        doc.text(line, 90, y, { align: 'center', width: pageWidth - 180 })
        y = doc.y + 10
      }
    }

    // Footer metadata
    const footerY = pageHeight - 105
    doc
      .fillColor('#4B5563')
      .font('Helvetica')
      .fontSize(11)
      .text(`Issued: ${issuedDate}`, 72, footerY, { align: 'left' })

    if (certificateNumber) {
      doc
        .fillColor('#4B5563')
        .font('Helvetica')
        .fontSize(11)
        .text(`Certificate No: ${certificateNumber}`, 72, footerY, {
          width: pageWidth - 144,
          align: 'right',
        })
    }

    doc
      .fillColor('#006838')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(issuer, 60, footerY + 26, { align: 'center' })

    doc.end()
  })
}
