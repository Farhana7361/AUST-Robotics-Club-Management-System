import { validateFormPayload } from '../validators/formValidators.js'
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { action, check, id, manager, one, rows, str } from '../../../shared-features/backend/workflow.js'
import { queue } from '../../../shared-features/backend/delivery.js'
const router = Router(),
  run = (fn) => action('ADMINISTRATION', fn)
const open =
  "status='PUBLISHED' and (opening_time is null or opening_time<=now()) and (closing_time is null or closing_time>now())"
async function fields(c, f, admin) {
  return rows(
    c,
    `select x.*,coalesce((select json_agg(o order by sort_order,field_option_id) from adm_form_field_options o where o.field_id=x.field_id and active),'[]') options from adm_form_fields x where form_id=$1 and status<>'REMOVED' and ($2 or (status='ACTIVE' and visibility='VISIBLE')) order by sort_order,field_id`,
    f,
    admin,
  )
}
router.get(
  '/forms',
  run(async (c, u) => {
    const forms = await rows(
      c,
      'select *,(' +
        open +
        ') available from adm_forms where $1 or (' +
        open +
        ') order by form_id desc',
      u.admin,
    )
    for (const f of forms) f.fields = await fields(c, f.form_id, u.admin)
    const applications = await rows(
      c,
      `select s.*,f.form_name,
 (select json_agg(a order by answer_id) from adm_form_answers a where a.submission_id=s.submission_id) answers,
 (select json_agg(h order by application_status_history_id) from adm_application_status_history h where h.submission_id=s.submission_id) timeline,
 (select json_agg(r order by application_review_id) from adm_application_reviews r where r.submission_id=s.submission_id and $1) reviews
 from adm_form_submissions s join adm_forms f using(form_id) where ($1 and s.status<>'DRAFT') or applicant_user_id=$2 order by submission_id desc`,
      u.admin,
      u.user_id,
    )
    return { forms, applications }
  }),
)
router.post(
  '/forms',
  manager,
  run(async (c, u, b) => {
    // The server owns the unique key, including for non-Latin or repeated titles.
    const { errors, payload } = validateFormPayload(
      { ...b, form_key: randomUUID() },
      { allowCustomType: true },
    )
    check(!errors.length, errors[0]?.message)
    const values = [
      payload.form_name,
      payload.form_type,
      payload.form_description,
      payload.status,
      payload.opening_time ?? null,
      payload.closing_time ?? null,
    ]
    return b.form_id
      ? one(
          c,
          'update adm_forms set form_name=$1,form_type=$2,form_description=$3,status=$4,opening_time=$5,closing_time=$6 where form_id=$7 returning form_id',
          ...values,
          id(b.form_id),
        )
      : one(
          c,
          'insert into adm_forms(form_name,form_type,form_description,status,opening_time,closing_time,form_key,owner_user_id) values($1,$2,$3,$4,$5,$6,$7,$8) returning form_id',
          ...values,
          payload.form_key,
          u.user_id,
        )
  }),
)
const choices = ['RADIO', 'CHECKBOX', 'SELECT', 'MULTI']
router.post(
  '/forms/:f/fields',
  manager,
  run(async (c, u, b, p) => {
    const f = id(p.f)
    await one(c, 'select from adm_forms where form_id=$1 for update', f)
    check(
      [...choices, 'TEXT', 'NUMBER', 'DATE', 'EMAIL', 'FILE', 'TEXTAREA'].includes(b.field_type),
      'Choose a field type',
    )
    const opts = [
      ...new Set(
        (b.options || '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ]
    check(!choices.includes(b.field_type) || opts.length, 'Provide options')
    const limit = b.limit ? id(b.limit) : null
    const args = [
      f,
      str(b.label),
      b.field_type,
      !!b.required_flag,
      Number(b.sort_order || 0),
      b.active ? 'ACTIVE' : 'INACTIVE',
      { limit },
    ]
    const { field_id } = b.field_id
      ? await one(
          c,
          'update adm_form_fields set label=$2,field_type=$3,required_flag=$4,sort_order=$5,status=$6,validation_rule=$7 where form_id=$1 and field_id=$8 returning field_id',
          ...args,
          id(b.field_id),
        )
      : await one(
          c,
          'insert into adm_form_fields(form_id,label,field_type,required_flag,sort_order,status,validation_rule,field_key) values($1,$2,$3,$4,$5,$6,$7,$8) returning field_id',
          ...args,
          randomUUID(),
        )
    await c.query('update adm_form_field_options set active=false where field_id=$1', [field_id])
    for (const [i, opt] of opts.entries())
      await c.query(
        'insert into adm_form_field_options(field_id,option_value,option_label,sort_order) values($1,$2,$2,$3) on conflict(field_id,option_value) do update set active=true,sort_order=$3',
        [field_id, str(opt, 120), i],
      )
  }),
)

router.post(
  '/forms/:f/remove',
  manager,
  run(async (c, u, b, p) => {
    const f = id(p.f)
    await one(c, 'select from adm_forms where form_id=$1 for update', f)
    if (b.field_id) {
      await one(
        c,
        "update adm_form_fields set status='REMOVED' where form_id=$1 and field_id=$2 returning field_id",
        f,
        id(b.field_id),
      )
      return
    }
    await c.query("update adm_forms set status='ARCHIVED' where form_id=$1", [f])
  }),
)
router.post(
  '/forms/:f/apply',
  run(async (c, u, b, p) => {
    const f = id(p.f)
    await one(c, 'select from adm_forms where form_id=$1 and ' + open + ' for update', f)
    const saving = b.draft === true
    const status = saving ? 'DRAFT' : 'SUBMITTED'
    const [previous] = await rows(
      c,
      "select submission_id,status from adm_form_submissions where form_id=$1 and applicant_user_id=$2 and status<>'WITHDRAWN' order by submission_id desc limit 1 for update",
      f,
      u.user_id,
    )
    check(!previous || previous.status === 'DRAFT', 'Already applied', 409)
    const name = saving && !b.name?.trim() ? null : str(b.name)
    let s = previous?.submission_id
    if (previous) {
      await c.query(
        'delete from adm_form_answer_options where answer_id in (select answer_id from adm_form_answers where submission_id=$1)',
        [s],
      )
      await c.query('delete from adm_form_answers where submission_id=$1', [s])
      await c.query(
        "update adm_form_submissions set applicant_name_snapshot=$2,status=$3,submitted_at=case when $3::varchar='SUBMITTED' then now() end where submission_id=$1",
        [s, name, status],
      )
    } else {
      s = (
        await one(
          c,
          "insert into adm_form_submissions(form_id,applicant_user_id,applicant_name_snapshot,applicant_email_snapshot,submission_number,status,submitted_at) values($1,$2,$3,$4,$5,$6,case when $6::varchar='SUBMITTED' then now() end) returning submission_id",
          f,
          u.user_id,
          name,
          u.email,
          randomUUID(),
          status,
        )
      ).submission_id
    }
    for (const field of await fields(c, f, false)) {
      const t = field.field_type,
        v = b.answers?.[field.field_id]
      const values = Array.isArray(v) ? v : [v]
      if (!values.length || v == null || String(v).trim() === '') {
        check(saving || !field.required_flag, field.label + ' is required')
        continue
      }
      const multi = ['CHECKBOX', 'MULTI'].includes(t)
      check(new Set(values).size === values.length, 'Duplicate choice')
      check(multi || values.length === 1, 'Choose one answer')
      const options = choices.includes(t)
        ? values.map((value) => {
            const o = field.options.find((o) => o.option_value === value)
            check(o, 'Invalid selection')
            return o.field_option_id
          })
        : []
      if (t === 'FILE')
        await one(
          c,
          'select from infra_files where uploaded_by_user_id=$1 and file_id=$2',
          u.user_id,
          id(v),
        )
      if (t === 'EMAIL') check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email')
      if (t === 'NUMBER') check(Number.isFinite(Number(v)), 'Invalid number')
      if (field.validation_rule?.limit)
        check(
          (t === 'NUMBER' ? Number(v) : String(v).length) <= field.validation_rule.limit,
          'Limit exceeded for ' + field.label,
        )
      const { answer_id } = await one(
        c,
        `insert into adm_form_answers(submission_id,field_id,field_key_snapshot,field_label_snapshot,field_type_snapshot,value_text,value_number,value_date,file_id,value_json) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning answer_id`,
        s,
        field.field_id,
        field.field_key,
        field.label,
        t,
        String(v),
        t === 'NUMBER' ? v : null,
        t === 'DATE' ? v : null,
        t === 'FILE' ? v : null,
        multi ? JSON.stringify(values) : null,
      )
      for (const o of options)
        await c.query('insert into adm_form_answer_options(answer_id,field_option_id) values($1,$2)', [
          answer_id,
          o,
        ])
    }
    if (previous?.status !== status)
      await c.query(
        'insert into adm_application_status_history(submission_id,from_status,to_status,changed_by_user_id) values($1,$2,$3,$4)',
        [s, previous?.status ?? null, status, u.user_id],
      )
    return { submission_id: s }
  }),
)
router.post(
  '/applications/:s',
  run(async (c, u, b, p) => {
    const s = id(p.s),
      a = await one(c, 'select * from adm_form_submissions where submission_id=$1 for update', s)
    const status = b.status
    if (status === 'WITHDRAWN')
      check(a.applicant_user_id === u.user_id && a.status === 'SUBMITTED', 'Cannot withdraw', 403)
    else {
      check(u.admin, 'Administrator only', 403)
      check(
        ['REVIEWED', 'SELECTED', 'REJECTED'].includes(status) &&
          !['WITHDRAWN', 'DRAFT'].includes(a.status) &&
          status !== a.status,
        'Invalid decision',
      )
      await c.query(
        'insert into adm_application_reviews(submission_id,reviewer_user_id,selection_status,remarks) values($1,$2,$3,$4)',
        [s, u.user_id, status, b.remarks || null],
      )
    }
    await c.query(
      "update adm_form_submissions set status=$2,withdrawn_at=case when $2::varchar='WITHDRAWN' then now() end,reviewed_at=case when $2::varchar<>'WITHDRAWN' then now() end where submission_id=$1",
      [s, status],
    )
    await c.query(
      'insert into adm_application_status_history(submission_id,from_status,to_status,changed_by_user_id,reason) values($1,$2,$3,$4,$5)',
      [s, a.status, status, u.user_id, status === 'WITHDRAWN' ? 'Withdrawn by applicant' : null],
    )
  }),
)
router.get(
  '/campaigns',
  manager,
  run(async (c) => ({
    forms: await rows(c, 'select form_id,form_name from adm_forms'),
    campaigns: await rows(
      c,
      `select a.*,(select json_agg(json_build_object('email',r.recipient_email,'status',m.status)) from adm_email_campaign_recipients r join infra_email_messages m using(message_id) where r.email_campaign_id=a.email_campaign_id) recipients from adm_email_campaigns a order by email_campaign_id desc`,
    ),
  })),
)
router.post(
  '/campaigns',
  manager,
  run(async (c, u, b) => {
    const f = b.form ? id(b.form) : null
    const targets = f
      ? await rows(
          c,
          `select applicant_email_snapshot email,submission_id from adm_form_submissions where form_id=$1 and ($2='ALL' or status=$2) and status not in ('DRAFT','WITHDRAWN')`,
          f,
          b.group,
        )
      : await rows(c, "select primary_email email,member_id from core_members where status='ACTIVE'")
    const emails = new Set(
      (b.selected || '')
        .toLowerCase()
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    )
    const campaign = await one(
      c,
      `insert into adm_email_campaigns(campaign_name,campaign_type,created_by_user_id,form_id,target_definition,status,started_at) values($1,$2,$3,$4,$5,'QUEUED',now()) returning email_campaign_id`,
      str(b.subject),
      str(b.type, 80),
      u.user_id,
      f,
      { group: b.group },
    )
    const seen = new Set()
    for (const t of targets) {
      const email = t.email?.trim().toLowerCase()
      if (!email || seen.has(email) || (emails.size && !emails.has(email))) continue
      seen.add(email)
      const msg = await queue(
        c,
        'ADMINISTRATION',
        'campaign',
        campaign.email_campaign_id,
        email,
        b.subject,
        str(b.message, 30000),
      )
      await c.query(
        "insert into adm_email_campaign_recipients(email_campaign_id,recipient_email,member_id,submission_id,message_id,status) values($1,$2,$3,$4,$5,'QUEUED')",
        [campaign.email_campaign_id, email, t.member_id, t.submission_id, msg],
      )
    }
    check(seen.size, 'No matching recipients')
    return campaign
  }),
)
export default router
