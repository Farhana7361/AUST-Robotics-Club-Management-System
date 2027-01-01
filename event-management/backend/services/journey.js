import { randomBytes, randomUUID } from 'node:crypto'
import { check, one, id, rows } from '../../../shared-features/backend/workflow.js'
import { queue, document } from '../../../shared-features/backend/delivery.js'
import { transaction } from '../../../shared-features/backend/database/db.js'
export async function notify(c, r, type, detail = '') {
  const reg = await one(
    c,
    'select r.event_id,p.email_snapshot,e.name,r.registration_number from evt_registrations r join evt_participants p using(participant_id) join evt_events e using(event_id) where registration_id=$1',
    r,
  )
  const message = reg.email_snapshot
    ? await queue(
        c,
        'EVENT',
        'registration',
        r,
        reg.email_snapshot,
        reg.name.slice(0, 130) + ' • ' + type.replaceAll('_', ' '),
        reg.registration_number + ' ' + type.replaceAll('_', ' ') + ' ' + detail,
      )
    : null
  await c.query(
    'insert into evt_notification_events(event_id,registration_id,notification_type,message_id,status) values($1,$2,$3,$4,$5)',
    [reg.event_id, r, type, message, message ? 'QUEUED' : 'NO_EMAIL'],
  )
}
export async function reserve(c, event, segments, draft = false) {
  const e = await one(
    c,
    `select configuration from evt_events where event_id=$1 and status in ('OPEN','PUBLISHED') and (registration_open_at is null or registration_open_at<=now()) and (registration_close_at is null or registration_close_at>now()) for update`,
    event,
  )
  check(Array.isArray(segments), 'Select segments')
  const ids = [...new Set(segments.map(id))]
  const all = await rows(
    c,
    "select * from evt_event_segments where event_id=$1 and status='ACTIVE' for update",
    event,
  )
  check(draft || !all.length || ids.length, 'Select at least one segment')
  check(!e.configuration?.singleSegment || ids.length <= 1, 'Select only one segment')
  if (!draft && e.configuration?.capacity) {
    const { n } = await one(
      c,
      "select count(*) n from evt_registrations where event_id=$1 and status not in ('REJECTED','CANCELLED','DRAFT')",
      event,
    )
    check(n < e.configuration.capacity, 'Event is full', 409)
  }
  for (const sid of ids) {
    const s = all.find((x) => x.segment_id === sid)
    check(s, 'Invalid segment')
    if (!draft && s.capacity) {
      const { n } = await one(
        c,
        "select count(*) n from evt_registration_segments join evt_registrations using(registration_id) where segment_id=$1 and status not in ('REJECTED','CANCELLED','DRAFT')",
        sid,
      )
      check(n < s.capacity, 'Segment is full', 409)
    }
  }
  return ids
}
export async function transition(c, u, b, p) {
  const r = await one(
    c,
    'select * from evt_registrations where registration_id=$1 and event_id=$2 for update',
    id(p.r),
    id(p.e),
  )
  const next = b.status
  check(
    { PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'], APPROVED: ['COMPLETED', 'CANCELLED'] }[
      r.status
    ]?.includes(next),
    'Invalid registration transition',
    409,
  )
  const stamp = {
    APPROVED: 'approved_at',
    REJECTED: 'rejected_at',
    COMPLETED: 'completed_at',
    CANCELLED: 'cancelled_at',
  }[next]
  await c.query('update evt_registrations set status=$2,' + stamp + '=now() where registration_id=$1', [
    p.r,
    next,
  ])
  if (next === 'APPROVED')
    await c.query(
      'insert into evt_qr_codes(registration_id,token) values($1,$2) on conflict(registration_id) do nothing',
      [p.r, randomBytes(32).toString('hex')],
    )
  if (next === 'CANCELLED')
    await c.query("update evt_qr_codes set status='REVOKED',revoked_at=now() where registration_id=$1", [
      p.r,
    ])
  if (next === 'COMPLETED')
    await c.query(
      "update evt_registration_segments set participation_status='COMPLETED',completed_at=now() where registration_id=$1",
      [p.r],
    )
  await notify(c, p.r, 'REGISTRATION_' + next)
}
export async function certificates() {
  await transaction(async (c) => {
    await c.query(
      `update evt_notification_events n set status=m.status from infra_email_messages m where n.message_id=m.message_id and n.status<>m.status`,
    )
    // Finalize only approved registrations when the organizer explicitly completes an event.
    const complete = await rows(
      c,
      "select r.registration_id,r.event_id from evt_registrations r join evt_events e using(event_id) where e.status='COMPLETED' and r.status='APPROVED' order by r.registration_id limit 100 for update of r skip locked",
    )
    for (const r of complete)
      await transition(c, null, { status: 'COMPLETED' }, { r: r.registration_id, e: r.event_id })
    // One participation record per completed registration, including unsegmented events.
    await c.query(`insert into evt_certificate_eligibility(registration_id,eligibility_type,eligible,reason)
 select r.registration_id,'PARTICIPATION',true,'Completed participation' from evt_registrations r
 where r.status='COMPLETED' and not exists(select from evt_certificate_eligibility el where el.registration_id=r.registration_id and registration_segment_id is null and eligibility_type='PARTICIPATION')
 and (not exists(select from evt_event_sessions s where s.event_id=r.event_id and status<>'CANCELLED') or exists(select from evt_attendance a where a.registration_id=r.registration_id and a.status in ('PRESENT','LATE','CHECKED_OUT'))) for update skip locked`)
    await c.query(`insert into evt_certificate_eligibility(registration_id,registration_segment_id,eligibility_type,eligible,reason)
 select rs.registration_id,rs.registration_segment_id,'WINNER',true,'Published top three' from evt_registration_segments rs join evt_results v using(registration_segment_id) join evt_registrations r using(registration_id) where r.status='COMPLETED' and v.result_status='PUBLISHED' and v.position_rank between 1 and 3 on conflict do nothing`)
    const list = await rows(
      c,
      `select el.eligibility_id,el.registration_id,p.display_name_snapshot,e.name,s.name segment,v.position_rank
 from evt_certificate_eligibility el join evt_registrations r using(registration_id) join evt_participants p using(participant_id) join evt_events e using(event_id)
 left join evt_registration_segments rs on rs.registration_segment_id=el.registration_segment_id
 left join evt_event_segments s on s.segment_id=rs.segment_id left join evt_results v on v.registration_segment_id=rs.registration_segment_id and v.result_status='PUBLISHED'
 where el.eligible and r.status='COMPLETED' and not exists(select from evt_certificates cert where cert.eligibility_id=el.eligibility_id) limit 50 for update of el skip locked`,
    )
    for (const x of list)
      await c.query(
        `insert into evt_certificates(eligibility_id,certificate_number,recipient_name_snapshot,event_name_snapshot,segment_name_snapshot,position_snapshot,status,issued_at) values($1,$2,$3,$4,$5,$6,'ISSUED',now()) on conflict do nothing`,
        [
          x.eligibility_id,
          'EV-' + randomUUID(),
          x.display_name_snapshot,
          x.name,
          x.segment,
          x.position_rank ? 'Rank ' + x.position_rank : null,
        ],
      )
    const pending = await rows(
      c,
      `select cert.*,el.registration_id from evt_certificates cert join evt_certificate_eligibility el using(eligibility_id) where el.eligible and cert.generated_document_id is null and cert.status in ('ISSUED','AVAILABLE','DELIVERED') limit 50 for update of cert skip locked`,
    )
    for (const x of pending) {
      const doc = await document(
        c,
        'EVENT',
        'certificate',
        x.certificate_id,
        x.certificate_number,
        x.recipient_name_snapshot,
        [x.event_name_snapshot, x.segment_name_snapshot, x.position_snapshot],
      )
      await c.query(
        "update evt_certificates set generated_document_id=$2,status='AVAILABLE',available_at=now() where certificate_id=$1",
        [x.certificate_id, doc],
      )
      await notify(c, x.registration_id, 'CERTIFICATE_AVAILABLE', x.certificate_number)
    }
  })
}
