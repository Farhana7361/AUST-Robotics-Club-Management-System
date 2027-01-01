import { Router } from 'express'
import QRCode from 'qrcode'
import { randomBytes } from 'node:crypto'
import { action, check, id, manager, one, rows, str } from '../../../shared-features/backend/workflow.js'
import { transition, notify } from '../services/journey.js'
const router = Router(),
  run = (fn) => action('EVENT', fn)
router.get(
  '/:e/draft',
  run(async (c, u, b, p) => {
    const [draft] = await rows(
      c,
      "select registration_id,display_name_snapshot full_name,phone_snapshot phone from evt_registrations join evt_participants using(participant_id) where event_id=$1 and user_id=$2 and status='DRAFT'",
      id(p.e),
      u.user_id,
    )
    if (!draft) return {}
    const fields = await rows(
      c,
      'select field_key_snapshot k,value_json v,value_text t from evt_registration_answers where registration_id=$1',
      draft.registration_id,
    )
    const answers = Object.fromEntries(
      fields.map(({ k, v, t }) => [
        k,
        Array.isArray(v) ? v.map((o) => o.option_value) : (v?.option_value ?? v ?? t),
      ]),
    )
    const segments = (
      await rows(
        c,
        'select segment_id from evt_registration_segments where registration_id=$1',
        draft.registration_id,
      )
    ).map((x) => x.segment_id)
    return { participant: { full_name: draft.full_name, phone: draft.phone || '' }, answers, segments }
  }),
)
const staffSQL =
  "select distinct event_id from evt_event_staff join core_roles using(role_id) where user_id=$1 and evt_event_staff.status='ACTIVE' and core_roles.status='ACTIVE' and role_key='EVENT_STAFF'"
async function operator(c, u, e) {
  check(
    u.admin || (await rows(c, staffSQL + ' and event_id=$2', u.user_id, e)).length,
    'Event staff only',
    403,
  )
}
router.get(
  '/portal',
  run(async (c, u) => {
    const events = await rows(
      c,
      "select event_id,name,venue,start_at,registration_close_at from evt_events where status in ('OPEN','PUBLISHED') and (registration_open_at is null or registration_open_at<=now()) and (registration_close_at is null or registration_close_at>now()) order by start_at",
    )
    const staff = await rows(
      c,
      'select event_id,name from evt_events where event_id in (' + staffSQL + ')',
      u.user_id,
    )
    const registrations = await rows(
      c,
      `select r.registration_id,r.event_id,r.registration_number,e.name,r.status,q.token from evt_registrations r join evt_participants p using(participant_id) join evt_events e using(event_id)
 left join evt_qr_codes q on q.registration_id=r.registration_id and q.status='ACTIVE' and (q.expires_at is null or q.expires_at>now()) and r.status='APPROVED' where p.user_id=$1 order by registered_at desc`,
      u.user_id,
    )
    for (const r of registrations) {
      if (r.token) r.image = await QRCode.toDataURL(r.token)
      r.segments = await rows(
        c,
        `select s.name,rs.participation_status,v.position_rank,v.score,v.time_value,v.marks,v.textual_result from evt_registration_segments rs join evt_event_segments s using(segment_id) left join evt_results v on v.registration_segment_id=rs.registration_segment_id and v.result_status='PUBLISHED' where registration_id=$1`,
        r.registration_id,
      )
      r.attendance = await rows(
        c,
        'select s.name,a.status,checked_in_at,checked_out_at from evt_attendance a join evt_event_sessions s using(session_id) where registration_id=$1',
        r.registration_id,
      )
      r.certificates = await rows(
        c,
        "select eligibility_type,eligible,reason,certificate_number,evt_certificates.status,case when eligible and evt_certificates.status in ('AVAILABLE','DELIVERED') then file_id end file_id from evt_certificate_eligibility left join evt_certificates using(eligibility_id) left join infra_generated_documents using(generated_document_id) where registration_id=$1",
        r.registration_id,
      )
    }
    return { events, staff, registrations }
  }),
)
router.get(
  '/:e/choices',
  run((c, u, b, p) =>
    rows(
      c,
      "select segment_id,name from evt_event_segments where event_id=$1 and status='ACTIVE' order by (rules->>'order')::int nulls last,segment_id",
      id(p.e),
    ),
  ),
)
router.get(
  '/:e/station',
  run(async (c, u, b, { e }) => {
    await operator(c, u, id(e))
    return {
      services: await rows(
        c,
        'select event_service_id,name,multi_use from evt_event_services where event_id=$1 and active',
        e,
      ),
      sessions: await rows(
        c,
        "select session_id,name from evt_event_sessions where event_id=$1 and status in ('SCHEDULED','ACTIVE')",
        e,
      ),
    }
  }),
)
router.post(
  '/:e/scan',
  run(async (c, u, b, { e }) => {
    await operator(c, u, id(e))
    const [q] = await rows(
      c,
      `select q.*,r.status registration_status,p.display_name_snapshot from evt_qr_codes q join evt_registrations r using(registration_id) join evt_participants p using(participant_id) join evt_events e using(event_id) where token=$1 and event_id=$2 and e.status not in ('ARCHIVED','CANCELLED','COMPLETED','DRAFT') for update of r,q`,
      str(b.token, 255),
      e,
    )
    check(q, 'Invalid QR for this event', 404)
    check(q.status === 'ACTIVE' && !q.revoked_at, 'QR revoked', 409)
    check(!q.expires_at || q.expires_at > new Date(), 'QR expired', 409)
    check(q.registration_status === 'APPROVED', 'Registration not approved', 409)
    const r = q.registration_id
    if (b.service) {
      const service = await one(
        c,
        'select * from evt_event_services where event_service_id=$1 and event_id=$2 and active',
        id(b.service),
        e,
      )
      const { seq } = await one(
        c,
        'select coalesce(max(usage_sequence),0)+1 seq from evt_service_usage where event_service_id=$1 and registration_id=$2',
        b.service,
        r,
      )
      check(service.multi_use || seq === 1, 'Already used', 409)
      await c.query(
        'insert into evt_service_usage(event_service_id,registration_id,qr_code_id,operator_user_id,usage_sequence) values($1,$2,$3,$4,$5)',
        [b.service, r, q.qr_code_id, u.user_id, seq],
      )
    } else {
      await one(
        c,
        `select from evt_event_sessions s where session_id=$1 and event_id=$2 and status in ('SCHEDULED','ACTIVE') and (segment_id is null or exists(select from evt_registration_segments rs where rs.segment_id=s.segment_id and registration_id=$3))`,
        id(b.session),
        e,
        r,
      )
      const result = b.out
        ? await c.query(
            "update evt_attendance set checked_out_at=now(),operator_user_id=$3,status='CHECKED_OUT' where session_id=$1 and registration_id=$2 and checked_in_at is not null and checked_out_at is null",
            [b.session, r, u.user_id],
          )
        : await c.query(
            'insert into evt_attendance(session_id,registration_id,operator_user_id,checked_in_at) values($1,$2,$3,now()) on conflict do nothing',
            [b.session, r, u.user_id],
          )
      check(result.rowCount, 'Duplicate scan or missing check-in', 409)
    }
    return { message: 'Recorded for ' + q.display_name_snapshot }
  }),
)
router.use(manager)
router.get(
  '/:e/control',
  run(async (c, u, b, { e }) => ({
    event: await one(c, 'select name,configuration from evt_events where event_id=$1', id(e)),
    segments: await rows(c, 'select * from evt_event_segments where event_id=$1 order by segment_id', e),
    services: await rows(c, 'select * from evt_event_services where event_id=$1', e),
    people: await rows(
      c,
      `select r.registration_id,r.status,p.display_name_snapshot,q.status qr_status from evt_registrations r join evt_participants p using(participant_id) left join evt_qr_codes q using(registration_id) where event_id=$1 and r.status<>'DRAFT' order by r.registration_id desc`,
      e,
    ),
    entries: await rows(
      c,
      `select rs.registration_segment_id,p.display_name_snapshot,s.name,v.result_status,v.position_rank,v.marks,v.score,v.time_value,v.textual_result,coalesce((select json_agg(h order by result_revision_id desc) from evt_result_revisions h where h.result_id=v.result_id),'[]') history from evt_registration_segments rs join evt_event_segments s using(segment_id) join evt_registrations r using(registration_id) join evt_participants p using(participant_id) left join evt_results v using(registration_segment_id) where r.event_id=$1 and r.status in ('APPROVED','COMPLETED') and rs.eligible_for_result order by s.name,p.display_name_snapshot`,
      e,
    ),
    notices: await rows(
      c,
      'select notification_type,triggered_at,status,registration_id from evt_notification_events where event_id=$1 order by triggered_at desc limit 100',
      e,
    ),
  })),
)
router.post(
  '/:e/settings',
  run(async (c, u, b, { e }) => {
    await c.query(
      "update evt_events set configuration=coalesce(configuration,'{}')||$2::jsonb where event_id=$1",
      [
        id(e),
        JSON.stringify({
          capacity: b.capacity ? id(b.capacity) : null,
          singleSegment: !!b.singleSegment,
        }),
      ],
    )
  }),
)
router.post(
  '/:e/segments',
  run(async (c, u, b, { e }) => {
    const values = [
      id(e),
      str(b.name),
      b.capacity ? id(b.capacity) : null,
      b.active ? 'ACTIVE' : 'INACTIVE',
      JSON.stringify({ order: b.order ? id(b.order) : 1 }),
      b.description || null,
    ]
    return b.segment_id
      ? one(
          c,
          "update evt_event_segments set name=$2,capacity=$3,status=$4,rules=coalesce(rules,'{}')||$5::jsonb,description=$6 where event_id=$1 and segment_id=$7 returning segment_id",
          ...values,
          id(b.segment_id),
        )
      : one(
          c,
          'insert into evt_event_segments(event_id,name,capacity,status,rules,description) values($1,$2,$3,$4,$5,$6) returning segment_id',
          ...values,
        )
  }),
)
router.post(
  '/:e/services',
  run(async (c, u, b, { e }) => {
    if (b.service)
      return one(
        c,
        'update evt_event_services set active=not active where event_id=$1 and event_service_id=$2 returning active',
        id(e),
        id(b.service),
      )
    const type = await one(
      c,
      'insert into evt_service_types(name) values($1) on conflict(name) do update set name=excluded.name returning service_type_id',
      str(b.name, 100),
    )
    await c.query(
      'insert into evt_event_services(event_id,service_type_id,name,multi_use) values($1,$2,$3,$4)',
      [id(e), type.service_type_id, b.name, !!b.multi],
    )
  }),
)
router.post('/:e/registration/:r', run(transition))
router.post(
  '/:e/qr/:r',
  run((c, u, b, p) =>
    one(
      c,
      `update evt_qr_codes q set status=case when $3 then 'REVOKED' else 'ACTIVE' end,revoked_at=case when $3 then now() end,expires_at=$4,token=case when $3 then token else $5 end from evt_registrations r where r.event_id=$1 and r.registration_id=$2 and r.registration_id=q.registration_id and r.status='APPROVED' returning q.status`,
      id(p.e),
      id(p.r),
      !!b.revoke,
      b.expires || null,
      randomBytes(32).toString('hex'),
    ),
  ),
)
router.post(
  '/:e/result/:s',
  run(async (c, u, b, p) => {
    const { registration_id } = await one(
      c,
      `select registration_id from evt_registration_segments join evt_registrations using(registration_id) where event_id=$1 and registration_segment_id=$2 and eligible_for_result and status in ('APPROVED','COMPLETED') for update`,
      id(p.e),
      id(p.s),
    )
    const [old] = await rows(c, 'select * from evt_results where registration_segment_id=$1', p.s)
    const status = b.status
    if (status === 'WITHDRAWN') {
      check(old && old.result_status !== 'WITHDRAWN', 'No result to withdraw', 409)
      const removed = await one(
        c,
        "update evt_results set result_status='WITHDRAWN',published_at=null where result_id=$1 returning *",
        old.result_id,
      )
      await c.query(
        'insert into evt_result_revisions(result_id,changed_by_user_id,previous_result,new_result,reason) values($1,$2,$3,$4,$5)',
        [old.result_id, u.user_id, old, removed, str(b.reason, 500)],
      )
      await c.query(
        "update evt_certificates set status='REVOKED' where eligibility_id in(select eligibility_id from evt_certificate_eligibility where registration_segment_id=$1 and eligibility_type='WINNER')",
        [p.s],
      )
      await c.query(
        "update evt_certificate_eligibility set eligible=false,reason='Result withdrawn' where registration_segment_id=$1 and eligibility_type='WINNER'",
        [p.s],
      )
      if (old.result_status === 'PUBLISHED') await notify(c, registration_id, 'RESULT_WITHDRAWN')
      return
    }
    check(['DRAFT', 'FINALIZED', 'PUBLISHED'].includes(status), 'Invalid status')
    if (old) str(b.reason, 500)
    const values = [b.score, b.marks, b.time_value].map((x) =>
      x === '' || x == null ? null : Number(x),
    )
    check(
      values.every((x) => x === null || (Number.isFinite(x) && x >= 0)) &&
        (values.some((x) => x !== null) || b.textual_result?.trim() || b.position_rank),
      'Enter a valid result',
    )
    const result = await one(
      c,
      `insert into evt_results(registration_segment_id,score,marks,time_value,textual_result,position_rank,result_status,finalized_at,published_at)
 values($1,$2,$3,$4,$5,$6,$7,case when $7::varchar<>'DRAFT' then now() end,case when $7::varchar='PUBLISHED' then now() end)
 on conflict(registration_segment_id) do update set score=$2,marks=$3,time_value=$4,textual_result=$5,position_rank=$6,result_status=$7,finalized_at=excluded.finalized_at,published_at=excluded.published_at returning *`,
      p.s,
      ...values,
      b.textual_result || null,
      b.position_rank ? id(b.position_rank) : null,
      status,
    )
    await c.query(
      'insert into evt_result_revisions(result_id,changed_by_user_id,previous_result,new_result,reason) values($1,$2,$3,$4,$5)',
      [result.result_id, u.user_id, old || null, result, b.reason || 'Initial entry'],
    )
    if (status === 'PUBLISHED') await notify(c, registration_id, 'RESULT_PUBLISHED')
  }),
)
export default router
