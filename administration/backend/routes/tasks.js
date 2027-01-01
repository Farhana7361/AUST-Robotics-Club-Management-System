import { Router } from 'express'
import { action, check, id, manager, one, rows, str } from '../../../shared-features/backend/workflow.js'
const router = Router(),
  run = (fn) => action('ADMINISTRATION', fn)
const members = `select pm.panel_membership_id,pm.panel_term_id,pm.team_id,m.member_name,m.member_id,m.user_id,p.position_name,p.can_assign_tasks,p.hierarchy_level,t.team_name,pt.panel_title from adm_panel_memberships pm join core_members m using(member_id) join adm_positions p using(position_id) join adm_panel_terms pt using(panel_term_id) join adm_teams t using(team_id)
 where pm.status='ACTIVE' and pt.status='ACTIVE' and t.status='ACTIVE' and p.status='ACTIVE' and m.status='ACTIVE' and current_date between pt.start_date and pt.end_date and pm.appointed_at<=current_date and (pm.ended_at is null or pm.ended_at>=current_date)`
const leads = (a, t) =>
  a.can_assign_tasks && a.team_id === t.team_id && a.panel_term_id === t.panel_term_id
const eligible = (a, t) =>
  leads(a, t) &&
  a.member_id !== t.member_id &&
  !t.can_assign_tasks &&
  t.hierarchy_level > 0 &&
  a.hierarchy_level > t.hierarchy_level
async function access(c, u, t) {
  const mine = await rows(c, members + ' and m.user_id=$1', u.user_id)
  const leader = u.admin || mine.some((a) => leads(a, t))
  const assignments = await rows(
    c,
    `select x.*,m.member_name from adm_task_assignees x join adm_panel_memberships using(panel_membership_id) join core_members m using(member_id) where task_id=$1 order by task_assignee_id`,
    t.task_id,
  )
  const own = assignments.filter(
    (x) =>
      mine.some((a) => a.panel_membership_id === x.panel_membership_id) &&
      !['REMOVED', 'ARCHIVED'].includes(x.status),
  )
  return { leader, assignments, own }
}
router.get(
  '/tasks',
  run(async (c, u) => {
    const all = await rows(c, members),
      leaders = all.filter((a) => a.user_id === u.user_id && a.can_assign_tasks)
    const tasks = []
    for (const t of await rows(c, 'select * from adm_tasks order by due_at,task_id')) {
      const { leader, assignments, own } = await access(c, u, t)
      if (!leader && !own.length) continue
      const history = await rows(
        c,
        'select h.*,email from adm_task_status_history h left join core_users on user_id=changed_by_user_id where task_id=$1 order by task_status_history_id',
        t.task_id,
      )
      const comments = await rows(
        c,
        'select x.*,email from adm_task_comments x join core_users on user_id=author_user_id where task_id=$1 order by task_comment_id',
        t.task_id,
      )
      for (const a of assignments) {
        a.mine = own.includes(a)
        a.versions = await rows(
          c,
          `select s.*,(select json_agg(json_build_object('file_id',file_id,'name',original_name)) from adm_task_submission_files join infra_files using(file_id) where task_submission_id=s.task_submission_id) files,(select json_agg(r order by reviewed_at) from adm_task_submission_reviews r where task_submission_id=s.task_submission_id) reviews from adm_task_submissions s where task_assignee_id=$1 order by version_no desc`,
          a.task_assignee_id,
        )
      }
      tasks.push({
        ...t,
        archived: assignments.some((a) => a.status === 'ARCHIVED'),
        history,
        comments,
        assignments,
        leader,
      })
    }
    return { leaders: leaders.map((a) => ({ ...a, targets: all.filter((t) => eligible(a, t)) })), tasks }
  }),
)
async function assign(c, u, t, a, targets) {
  check(Array.isArray(targets) && targets.length, 'Select at least one assignee')
  const all = await rows(c, members)
  for (const key of new Set(targets.map(id))) {
    const target = all.find((x) => x.panel_membership_id === key)
    check(target && eligible(a, target), 'Assignee must be a junior member of your team and term', 403)
    await c.query(
      `insert into adm_task_assignees(task_id,panel_membership_id,assigned_by_user_id) values($1,$2,$3) on conflict(task_id,panel_membership_id) do update set status='ASSIGNED',assigned_at=now(),assigned_by_user_id=$3 where adm_task_assignees.status='REMOVED'`,
      [t, key, u.user_id],
    )
  }
}
function details(b) {
  check(
    ['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(b.priority) && Number.isFinite(Date.parse(b.due_at)),
    'Choose a priority and deadline',
  )
  return [str(b.title), str(b.description, 10000), b.priority, b.due_at]
}
router.post(
  '/tasks',
  run(async (c, u, b) => {
    const a = await one(
      c,
      members + ' and m.user_id=$1 and pm.panel_membership_id=$2 and p.can_assign_tasks for share',
      u.user_id,
      id(b.leader),
    )
    const t = await one(
      c,
      `insert into adm_tasks(panel_term_id,team_id,assigner_membership_id,task_title,task_description,priority,due_at,status) values($1,$2,$3,$4,$5,$6,$7,'TODO') returning task_id`,
      a.panel_term_id,
      a.team_id,
      a.panel_membership_id,
      ...details(b),
    )
    await assign(c, u, t.task_id, a, b.targets)
    await c.query(
      "insert into adm_task_status_history(task_id,to_status,changed_by_user_id) values($1,'TODO',$2)",
      [t.task_id, u.user_id],
    )
    return t
  }),
)
router.post(
  '/tasks/:t/:op',
  run(async (c, u, b, { t, op }) => {
    const task = await one(c, 'select * from adm_tasks where task_id=$1 for update', id(t))
    const { leader, own, assignments } = await access(c, u, task)
    check(leader || own.length, 'Not assigned', 403)
    const archived = assignments.some((a) => a.status === 'ARCHIVED')
    if (op === 'archive' || op === 'restore') {
      check(leader, 'Leaders only', 403)
      check(archived === (op === 'restore'), 'Invalid archive action', 409)
      if (archived)
        await c.query(
          "update adm_task_assignees a set status=coalesce((select s.status from adm_task_submissions s where s.task_assignee_id=a.task_assignee_id order by version_no desc limit 1),'ASSIGNED') where task_id=$1 and status='ARCHIVED'",
          [t],
        )
      else
        await c.query(
          "update adm_task_assignees set status='ARCHIVED' where task_id=$1 and status<>'REMOVED'",
          [t],
        )
      await c.query(
        "insert into infra_audit_logs(actor_user_id,module_name,entity_type,entity_id,action) values($1,'ADMINISTRATION','task',$2,$3)",
        [u.user_id, t, op],
      )
      return
    }
    check(!archived, 'Restore task first', 409)
    if (op === 'comment') {
      if (b.parent)
        await one(
          c,
          'select from adm_task_comments where task_id=$1 and task_comment_id=$2',
          t,
          id(b.parent),
        )
      return one(
        c,
        'insert into adm_task_comments(task_id,author_user_id,parent_comment_id,body) values($1,$2,$3,$4) returning task_comment_id',
        t,
        u.user_id,
        b.parent || null,
        str(b.body, 5000),
      )
    }
    if (op === 'status') {
      check(
        ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'].includes(b.status) && b.status !== task.status,
        'Invalid transition',
      )
      check(leader || ![b.status, task.status].includes('DONE'), 'Leader must confirm completion', 403)
      if (b.status === 'BLOCKED') str(b.reason, 500)
      await c.query(
        "update adm_tasks set status=$2,blocked_reason=case when $2::varchar='BLOCKED' then $3::text end,completed_at=case when $2::varchar='DONE' then now() end where task_id=$1",
        [t, b.status, b.reason || null],
      )
      await c.query(
        'insert into adm_task_status_history(task_id,from_status,to_status,changed_by_user_id,reason) values($1,$2,$3,$4,$5)',
        [t, task.status, b.status, u.user_id, b.reason || null],
      )
      return
    }
    check(task.status !== 'DONE', 'Reopen task first', 409)
    if (op === 'submit') {
      const a = id(b.assignee)
      check(
        own.some((x) => x.task_assignee_id === a),
        'Only the assignee can submit',
        403,
      )
      const [last] = await rows(
        c,
        'select * from adm_task_submissions where task_assignee_id=$1 order by version_no desc limit 1',
        a,
      )
      check(!last || last.status === 'REVISION_REQUESTED', 'Revision not requested', 409)
      check(b.text?.trim() || b.link || b.files?.length, 'Add work to submit')
      check(!b.link || /^https?:\/\/[^\s]+$/i.test(b.link), 'Use an HTTP or HTTPS link')
      const s = await one(
        c,
        'insert into adm_task_submissions(task_assignee_id,version_no,submission_text,submission_link) values($1,$2,$3,$4) returning task_submission_id',
        a,
        (last?.version_no || 0) + 1,
        b.text || null,
        b.link || null,
      )
      for (const f of b.files || [])
        await one(
          c,
          'insert into adm_task_submission_files(task_submission_id,file_id) select $1,file_id from infra_files where file_id=$2 and uploaded_by_user_id=$3 returning file_id',
          s.task_submission_id,
          id(f),
          u.user_id,
        )
      await c.query("update adm_task_assignees set status='SUBMITTED' where task_assignee_id=$1", [a])
      return s
    }
    check(leader, 'Leader only', 403)
    if (op === 'edit') {
      await c.query(
        'update adm_tasks set task_title=$2,task_description=$3,priority=$4,due_at=$5 where task_id=$1',
        [t, ...details(b)],
      )
      if (b.targets?.length) {
        const actor = await one(
          c,
          members + ' and m.user_id=$1 and pm.team_id=$2 and pm.panel_term_id=$3 and p.can_assign_tasks',
          u.user_id,
          task.team_id,
          task.panel_term_id,
        )
        await assign(c, u, t, actor, b.targets)
      }
    } else if (op === 'remove') {
      await one(
        c,
        "update adm_task_assignees set status='REMOVED' where task_assignee_id=$1 and task_id=$2 and (select count(*) from adm_task_assignees where task_id=$2 and status<>'REMOVED')>1 returning task_assignee_id",
        id(b.assignee),
        t,
      )
    } else if (op === 'review') {
      check(['APPROVED', 'REVISION_REQUESTED'].includes(b.status), 'Invalid review')
      const s = await one(
        c,
        `update adm_task_submissions s set status=$3 from adm_task_assignees a where a.task_id=$1 and a.status<>'REMOVED' and s.task_assignee_id=a.task_assignee_id and s.task_submission_id=$2 and s.status='SUBMITTED' returning s.task_assignee_id`,
        t,
        id(b.version),
        b.status,
      )
      await c.query(
        'insert into adm_task_submission_reviews(task_submission_id,reviewer_user_id,review_status,remarks) values($1,$2,$3,$4)',
        [b.version, u.user_id, b.status, str(b.remarks, 2000)],
      )
      await c.query(
        "update adm_task_assignees set status=$2,completed_at=case when $2::varchar='APPROVED' then now() end where task_assignee_id=$1",
        [s.task_assignee_id, b.status],
      )
    } else check(false, 'Unknown action')
  }),
)
router.post(
  '/members/link',
  manager,
  run(async (c, u, b) => {
    const account = await one(
      c,
      'select user_id,email from core_users where email=$1',
      str(b.email, 255).toLowerCase(),
    )
    return one(
      c,
      `insert into core_members(member_name,member_code,primary_email,user_id) values($1,$2,$3,$4) on conflict(member_code) do update set user_id=excluded.user_id where core_members.user_id is null and lower(core_members.primary_email)=excluded.primary_email returning member_id`,
      str(b.name),
      str(b.code, 90),
      account.email,
      account.user_id,
    )
  }),
)
export async function taskFile(c, u, file) {
  const list = await rows(
    c,
    'select t.* from adm_tasks t join adm_task_assignees using(task_id) join adm_task_submissions using(task_assignee_id) join adm_task_submission_files using(task_submission_id) where file_id=$1',
    file,
  )
  for (const task of list) {
    const x = await access(c, u, task)
    if (x.leader || x.own.length) return true
  }
  return false
}
export default router
