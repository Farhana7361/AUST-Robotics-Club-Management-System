import { randomUUID } from 'node:crypto'
import { transaction } from '../../../shared-features/backend/database/db.js'
import { rows } from '../../../shared-features/backend/workflow.js'
import { document } from '../../../shared-features/backend/delivery.js'
export async function dispatch() {
  await transaction(async (c) => {
    await c.query(
      'update adm_email_campaign_recipients r set status=m.status from infra_email_messages m where r.message_id=m.message_id and r.status<>m.status',
    )
    await c.query(
      `update adm_email_campaigns a set completed_at=now(),status=case when exists(select from adm_email_campaign_recipients r where r.email_campaign_id=a.email_campaign_id and status='FAILED') then 'FAILED' else 'COMPLETED' end where a.status='QUEUED' and not exists(select from adm_email_campaign_recipients r where r.email_campaign_id=a.email_campaign_id and status='QUEUED')`,
    )
    const due = await rows(
      c,
      `select pm.panel_membership_id,m.member_name,p.position_name,t.team_name,pt.panel_title from adm_panel_memberships pm join core_members m using(member_id) join adm_positions p using(position_id) join adm_panel_terms pt using(panel_term_id) left join adm_teams t using(team_id) where pm.status<>'VOID' and (pt.end_date<current_date or pt.status='ARCHIVED') and not exists(select from adm_member_certificates mc where mc.panel_membership_id=pm.panel_membership_id) limit 50 for update of pm skip locked`,
    )
    for (const x of due)
      await c.query(
        `insert into adm_member_certificates(panel_membership_id,certificate_number,snapshot_date,member_name_snapshot,term_snapshot,position_snapshot,team_snapshot,status,issued_at) values($1,$2,current_date,$3,$4,$5,$6,'ISSUED',now()) on conflict do nothing`,
        [
          x.panel_membership_id,
          'EP-' + randomUUID(),
          x.member_name,
          x.panel_title,
          x.position_name,
          x.team_name,
        ],
      )
    const pending = await rows(
      c,
      `select mc.* from adm_member_certificates mc join adm_panel_memberships pm using(panel_membership_id) join adm_panel_terms pt using(panel_term_id) where pm.status<>'VOID' and generated_document_id is null and (mc.status in ('ISSUED','AVAILABLE','DELIVERED') or (mc.status='PENDING' and (pt.end_date<current_date or pt.status='ARCHIVED'))) limit 50 for update of mc skip locked`,
    )
    for (const x of pending) {
      const doc = await document(
        c,
        'ADMINISTRATION',
        'panel',
        x.member_certificate_id,
        x.certificate_number,
        x.member_name_snapshot,
        [x.position_snapshot, x.team_snapshot, x.term_snapshot],
      )
      await c.query(
        "update adm_member_certificates set generated_document_id=$2,status='AVAILABLE',issued_at=coalesce(issued_at,now()),available_at=now() where member_certificate_id=$1",
        [x.member_certificate_id, doc],
      )
    }
  })
}
