import { useState } from 'react'
import {
  Workspace,
  Edit,
  Field,
  Card,
  FileLink,
} from '../../../shared-features/frontend/components/Workspace.jsx'
import { upload } from '../../../shared-features/frontend/services/upload.js'
import Button from '../../../shared-features/frontend/components/Button.jsx'
const path = '/administration/tasks'
function Composer({ leader, task, run }) {
  return (
    <Edit
      clear={!task}
      label={task ? 'Update task' : 'Assign task'}
      submit={(v, d) =>
        run(task ? path + '/' + task.task_id + '/edit' : path, {
          ...v,
          targets: d.getAll('targets'),
          leader: leader?.panel_membership_id,
        })
      }
    >
      <Field name="title" label="Title" required value={task?.task_title} />
      <Field
        name="description"
        type="textarea"
        label="Description"
        required
        value={task?.task_description}
      />
      <Field
        label="Priority"
        name="priority"
        choices={['NORMAL', 'HIGH', 'URGENT', 'LOW']}
        value={task?.priority || 'NORMAL'}
      />
      <Field label="Deadline" name="due_at" type="datetime-local" required value={task?.due_at} />
      {leader && (
        <fieldset className="basis-full">
          <legend>{task ? 'Add assignees' : 'Assign to'}</legend>
          {!leader.targets.length && 'No eligible junior members.'}
          {leader.targets.map((x) => (
            <label className="mr-4" key={x.panel_membership_id}>
              <input type="checkbox" name="targets" data-multi="yes" value={x.panel_membership_id} />{' '}
              {x.member_name}
            </label>
          ))}
        </fieldset>
      )}
    </Edit>
  )
}
function Task({ t, run, leaders }) {
  const url = path + '/' + t.task_id + '/',
    [reply, set] = useState(null)
  const leader = leaders.find((x) => x.team_id === t.team_id && x.panel_term_id === t.panel_term_id)
  return (
    <Card title={t.task_title}>
      <p className="text-brand-300">
        {t.priority} · {t.status} · Due {new Date(t.due_at).toLocaleString()}
      </p>
      <p>{t.task_description}</p>
      {t.leader && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => run(url + (t.archived ? 'restore' : 'archive'))}
        >
          {t.archived ? 'Restore task' : 'Archive task'}
        </Button>
      )}
      <fieldset disabled={t.archived} className="min-w-0">
        {t.leader && (
          <details>
            <summary>Edit assignment</summary>
            <Composer task={t} leader={leader} run={run} />
          </details>
        )}
        <details>
          <summary>Progress & history</summary>
          {t.history.map((x) => (
            <p key={x.task_status_history_id}>
              {new Date(x.created_at).toLocaleString()} · {x.email} · {x.to_status} {x.reason}
            </p>
          ))}
          <Edit submit={(v) => run(url + 'status', v)}>
            <Field
              name="status"
              label="New status"
              choices={['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'].filter(
                (x) => x !== t.status && (t.leader || x !== 'DONE'),
              )}
            />
            <Field label="Reason" name="reason" />
          </Edit>
        </details>
        {t.assignments.map((a) => (
          <details key={a.task_assignee_id}>
            <summary>
              {a.member_name} · {a.status} · {a.versions.length} versions
            </summary>
            {a.mine && ['ASSIGNED', 'REVISION_REQUESTED'].includes(a.status) && (
              <Edit
                clear
                label="Submit work"
                submit={(v) =>
                  run(url + 'submit', async () => ({
                    text: v.text,
                    link: v.link,
                    assignee: a.task_assignee_id,
                    files: await Promise.all(
                      Array.from(
                        document.getElementById('attachments' + a.task_assignee_id).files,
                        upload,
                      ),
                    ),
                  }))
                }
              >
                <Field label="Work" name="text" type="textarea" />
                <Field label="Link" name="link" type="url" />
                <label>
                  Attachments
                  <input type="file" multiple id={'attachments' + a.task_assignee_id} />
                </label>
              </Edit>
            )}
            {a.versions.map((x) => (
              <div key={x.task_submission_id} className="row space-y-2">
                <h3>
                  Version {x.version_no} · {x.status}
                </h3>
                <p>{x.submission_text}</p>
                {x.submission_link && /^https?:\/\//i.test(x.submission_link) && (
                  <a className="underline" href={x.submission_link}>
                    Open submission
                  </a>
                )}
                {x.files?.map((f) => (
                  <p key={f.file_id}>
                    <FileLink id={f.file_id}>{f.name}</FileLink>
                  </p>
                ))}
                {x.reviews?.map((r) => (
                  <p key={r.task_submission_review_id}>
                    {r.review_status} · {r.remarks}
                  </p>
                ))}
                {t.leader && x.status === 'SUBMITTED' && (
                  <Edit
                    label="Review"
                    submit={(v) => run(url + 'review', { ...v, version: x.task_submission_id })}
                  >
                    <Field label="Decision" name="status" choices={['APPROVED', 'REVISION_REQUESTED']} />
                    <Field label="Feedback" name="remarks" required />
                  </Edit>
                )}
              </div>
            ))}
            {t.leader && a.status !== 'REMOVED' && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => run(url + 'remove', { assignee: a.task_assignee_id })}
              >
                Remove assignment
              </Button>
            )}
          </details>
        ))}
        <details>
          <summary>Discussion ({t.comments.length})</summary>
          {t.comments.map((x) => (
            <div key={x.task_comment_id} className="row">
              <p>
                #{x.task_comment_id} · {x.email} · {new Date(x.created_at).toLocaleString()}{' '}
                {x.parent_comment_id && ' · Reply to #' + x.parent_comment_id}
              </p>
              <p>{x.body}</p>
              <button className="text-brand-300" onClick={() => set(x.task_comment_id)}>
                Reply
              </button>
            </div>
          ))}
          <Edit
            clear
            label="Post"
            submit={async (v) => {
              const ok = await run(url + 'comment', { ...v, parent: reply })
              if (ok) set(null)
              return ok
            }}
          >
            <Field label={reply ? 'Reply to #' + reply : 'Comment'} name="body" required />
          </Edit>
        </details>
      </fieldset>
    </Card>
  )
}
export default function TaskManagement() {
  return (
    <Workspace title="Team tasks" path={path}>
      {({ tasks, leaders }, run) => (
        <>
          {leaders.map((l) => (
            <Card key={l.panel_membership_id} title={l.team_name + ' · ' + l.panel_title}>
              <Composer leader={l} run={run} />
            </Card>
          ))}
          {!tasks.length && <p>No tasks assigned.</p>}
          <p>
            {tasks.filter((t) => !t.archived && t.status === 'DONE').length} completed ·{' '}
            {
              tasks.filter(
                (t) =>
                  !t.archived &&
                  t.status !== 'DONE' &&
                  t.due_at &&
                  Date.parse(t.due_at) < new Date().getTime(),
              ).length
            }{' '}
            overdue
          </p>
          {tasks
            .filter((t) => !t.archived)
            .map((t) => (
              <Task key={t.task_id} t={t} run={run} leaders={leaders} />
            ))}
          {tasks.some((t) => t.archived) && (
            <details>
              <summary>Archived tasks</summary>
              {tasks
                .filter((t) => t.archived)
                .map((t) => (
                  <Task key={t.task_id} t={t} run={run} leaders={leaders} />
                ))}
            </details>
          )}
        </>
      )}
    </Workspace>
  )
}
