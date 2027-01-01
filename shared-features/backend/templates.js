import { one, rows, str, check } from './workflow.js'

const definitions = [
  ['EVENT', 'registration', 'Event updates'],
  ['ADMINISTRATION', 'campaign', 'Club campaigns'],
  ['SHARED', 'signup', 'Account verification'],
  ['EVENT', 'certificate', 'Event certificates'],
  ['ADMINISTRATION', 'certificate', 'Panel certificates'],
]
const key = (scope, kind) => 'club.' + scope.toLowerCase() + '.' + kind
async function insert(c, scope, kind, label, version = 1, actor = null, values = {}) {
  const args = [key(scope, kind), label, scope, version, actor]
  if (kind === 'certificate') {
    const config = {
      heading: str(values.heading ?? 'AUST ROBOTICS CLUB', 42),
      title: str(values.title ?? 'Certificate of Recognition', 52),
      intro: str(values.intro ?? 'Presented to', 60),
    }
    return c.query(
      `insert into infra_document_templates(template_key,template_name,module_scope,version_no,created_by_user_id,configuration,document_type) values($1,$2,$3,$4,$5,$6,'CERTIFICATE') on conflict(template_key,version_no) do nothing`,
      [...args, config],
    )
  }
  const subject = str(values.subject ?? '{{subject}}', 120),
    body = str(values.body ?? '{{message}}\n\n{{link}}', 3000)
  check(
    !/[\r\n]/.test(subject) &&
      subject.split('{{subject}}').length === 2 &&
      body.includes('{{message}}') &&
      body.includes('{{link}}') &&
      !/[{}]/.test(
        subject.replace('{{subject}}', '') +
          body.replaceAll('{{message}}', '').replaceAll('{{link}}', ''),
      ),
    'Keep the indicated placeholders and use a single-line subject.',
  )
  return c.query(
    `insert into infra_email_templates(template_key,name,module_scope,version_no,created_by_user_id,subject_template,body_text,variables_schema) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(template_key,version_no) do nothing`,
    [...args, subject, body, JSON.stringify(['subject', 'message', 'link'])],
  )
}
export async function template(c, scope, kind) {
  const def = definitions.find(([s, k]) => scope === s && kind === k)
  check(def, 'Unknown template')
  const sql =
    kind === 'certificate'
      ? "select * from infra_document_templates where template_key=$1 and status='ACTIVE' order by version_no desc limit 1"
      : "select * from infra_email_templates where template_key=$1 and status='ACTIVE' order by version_no desc limit 1"
  const name = key(scope, kind)
  const [current] = await rows(c, sql, name)
  if (current) return current
  await insert(c, ...def)
  return one(c, sql, name)
}
export async function listTemplates(c) {
  const result = []
  for (const [scope, kind, label] of definitions) {
    if (kind === 'signup') continue
    const t = await template(c, scope, kind)
    result.push({
      scope,
      kind,
      label,
      version: t.version_no,
      ...(t.configuration || { subject: t.subject_template, body: t.body_text }),
    })
  }
  return result
}
export async function revise(c, u, b) {
  const def = definitions.find(([s, k]) => b.scope === s && b.kind === k && k !== 'signup')
  check(def, 'Unknown template')
  const t = await template(c, b.scope, b.kind)
  check(
    t.version_no === b.version && (await insert(c, ...def, b.version + 1, u.user_id, b)).rowCount === 1,
    'Template changed. Refresh and retry.',
    409,
  )
}
