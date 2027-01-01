import crypto from 'node:crypto'
import nodemailer from 'nodemailer'
import env from '../../../server/config/env.js'

let cachedTransporter = null

function getTransporter() {
  if (!env.email.smtpHost) return null
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.email.smtpHost,
      port: env.email.smtpPort,
      secure: env.email.smtpSecure,
      auth: env.email.smtpUser
        ? { user: env.email.smtpUser, pass: env.email.smtpPass }
        : undefined,
    })
  }
  return cachedTransporter
}

/**
 * Send an email message via configured SMTP provider, or use a safe
 * dry-run console provider when SMTP_HOST is not configured.
 */
export async function deliverEmail({ to, cc, bcc, subject, html, text }) {
  const transporter = getTransporter()
  const from = `"${env.email.fromName}" <${env.email.fromAddress}>`

  if (!transporter) {
    const mockId = `dryrun-${crypto.randomUUID()}`
    console.log(`[email:dry-run] to=${to} subject="${subject}" id=${mockId}`)
    return {
      provider: 'DRY_RUN',
      providerMessageId: mockId,
    }
  }

  const info = await transporter.sendMail({
    from,
    to,
    cc: Array.isArray(cc) && cc.length ? cc : undefined,
    bcc: Array.isArray(bcc) && bcc.length ? bcc : undefined,
    subject,
    html: html || undefined,
    text: text || undefined,
  })

  return {
    provider: env.email.provider || 'SMTP',
    providerMessageId: info.messageId || null,
  }
}
