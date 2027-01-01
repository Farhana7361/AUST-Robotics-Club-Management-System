import { template } from './templates.js'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import nodemailer from 'nodemailer'
import { one, check, wrap } from './workflow.js'
import pool, { transaction } from './database/db.js'
import env from '../../server/config/env.js'
const root = path.resolve(process.env.STORAGE_DIR || '.club-storage')
export async function saveFile(c, uid, name, data) {
  check(
    Buffer.isBuffer(data) && data.length > 0 && data.length <= 5 * 1024 * 1024,
    'File must be 1 byte to 5 MB',
  )
  const key = randomUUID()
  await mkdir(root, { recursive: true, mode: 0o700 })
  await writeFile(path.join(root, key), data, { mode: 0o600, flag: 'wx' })
  return (
    await one(
      c,
      "insert into infra_files(uploaded_by_user_id,original_name,storage_provider,storage_key,file_size_bytes) values($1,$2,'LOCAL',$3,$4) returning file_id",
      uid,
      name.slice(0, 240),
      key,
      data.length,
    )
  ).file_id
}
export const download = wrap(async (req, res, next) => {
  const file = await one(
    pool,
    "select * from infra_files where file_id=$1 and storage_provider='LOCAL' and status='ACTIVE'",
    req.params.file,
  )
  check(/^[a-f0-9-]{36}$/.test(file.storage_key), 'File unavailable', 404)
  check(
    req.user.admin || req.canDownload || file.uploaded_by_user_id === req.user.user_id,
    'Access denied',
    403,
  )
  res
    .set('X-Content-Type-Options', 'nosniff')
    .download(path.join(root, file.storage_key), file.original_name, (e) => {
      if (e) next(e)
    })
})
export async function document(c, module, entity, source, number, name, details) {
  const { document_template_id, configuration } = await template(c, module, 'certificate')
  const pdf = new PDFDocument({ layout: 'landscape', size: 'A4' })
  const buffers = []
  const data = new Promise((resolve, reject) => {
    pdf.on('data', (b) => buffers.push(b))
    pdf.on('end', () => resolve(Buffer.concat(buffers)))
    pdf.on('error', reject)
  })
  pdf.rect(30, 30, 782, 535).lineWidth(3).stroke('#006838')
  if (process.env.CERT_FONT) pdf.font(process.env.CERT_FONT)
  const line = (text, size, y) => {
    const height = y === 348 ? 138 : 64
    while (size > 8 && pdf.fontSize(size).heightOfString(text, { width: 712 }) > height) size--
    pdf.fontSize(size).text(text, 65, y, { width: 712, height, align: 'center', ellipsis: true })
  }
  pdf.fillColor('#006838')
  line(configuration.heading, 21, 87)
  line(configuration.title, 36, 147)
  pdf.fillColor('#15281f')
  line(configuration.intro, 15, 220)
  line(name, name.length > 45 ? 18 : 30, 254)
  line(details.filter(Boolean).join('  /  '), 16, 348)
  line(number, 12, 501)
  pdf.end()
  const file = await saveFile(c, null, number + '.pdf', await data)
  return (
    await one(
      c,
      "insert into infra_generated_documents(file_id,source_module,source_entity_type,source_entity_id,document_type,document_template_id) values($1,$2,$3,$4,'CERTIFICATE',$5) returning generated_document_id",
      file,
      module,
      entity,
      source,
      document_template_id,
    )
  ).generated_document_id
}
export async function queue(c, module, entity, source, email, subject, text) {
  const t = await template(c, module, entity)
  const link =
    env.clientUrl + (module === 'EVENT' ? '/portal' : entity === 'signup' ? '/login' : '/dashboard')
  const rendered = t.body_text.replace(/{{(message|link)}}/g, (_, field) =>
    field === 'link' ? link : text,
  )
  return (
    await one(
      c,
      `insert into infra_email_messages(source_module,source_entity_type,source_entity_id,to_email,subject,body_text,template_id,queued_at) values($1,$2,$3,$4,$5,$6,$7,now()) returning message_id`,
      module,
      entity,
      source,
      email,
      t.subject_template
        .replace('{{subject}}', () => subject)
        .replace(/[\r\n]/g, ' ')
        .slice(0, 500),
      rendered,
      t.template_id,
    )
  ).message_id
}
const transport =
  process.env.SMTP_URL && process.env.MAIL_FROM
    ? nodemailer.createTransport(process.env.SMTP_URL, {
        connectionTimeout: 10000,
        socketTimeout: 30000,
      })
    : null
export async function deliver(sender = transport) {
  if (!sender) return false
  return transaction(async (c) => {
    const {
      rows: [msg],
    } =
      await c.query(`select m.*,(select count(*)::int from infra_email_delivery_attempts a where a.message_id=m.message_id) attempts from infra_email_messages m
 where status='QUEUED' and source_module in ('EVENT','ADMINISTRATION','SHARED') and source_entity_type in ('registration','campaign','signup') and not exists(select from infra_email_delivery_attempts a where a.message_id=m.message_id and attempted_at>now()-interval '5 minutes') order by (source_entity_type='signup') desc,message_id limit 1 for update skip locked`)
    if (!msg) return false
    let status = 'SENT',
      error = null,
      providerId = null
    try {
      providerId = (
        await sender.sendMail({
          from: process.env.MAIL_FROM,
          to: { address: msg.to_email, name: '' },
          subject: msg.subject,
          text: msg.body_text,
          html: msg.body_html || undefined,
          disableFileAccess: true,
          disableUrlAccess: true,
        })
      ).messageId
    } catch (e) {
      status = 'FAILED'
      error = e.code || 'SMTP_ERROR'
    }
    await c.query(
      "insert into infra_email_delivery_attempts(message_id,attempt_no,provider,provider_message_id,status,error_message) values($1,$2,'SMTP',$3,$4,$5)",
      [msg.message_id, msg.attempts + 1, providerId, status, error],
    )
    const next = error && msg.attempts < 2 ? 'QUEUED' : status
    await c.query(
      "update infra_email_messages set status=$2,last_error=$3,body_text=case when source_entity_type='signup' and $2::varchar<>'QUEUED' then '[verification code removed]' else body_text end,sent_at=case when $2::varchar='SENT' then now() end,failed_at=case when $2::varchar='FAILED' then now() end where message_id=$1",
      [msg.message_id, next, error],
    )
    return true
  })
}
