import {
  Workspace,
  Edit,
  Field,
  Card,
  FileLink,
} from '../../../shared-features/frontend/components/Workspace.jsx'
import { useAuth } from '../../../shared-features/frontend/auth/AuthContext.jsx'
import { upload } from '../../../shared-features/frontend/services/upload.js'
import Button from '../../../shared-features/frontend/components/Button.jsx'
const path = '/administration/forms'
function Settings({ f = {}, run }) {
  return (
    <Edit
      label={f.form_id ? 'Save settings' : 'Create form'}
      clear={!f.form_id}
      submit={(v) => run(path, { ...v, form_id: f.form_id })}
    >
      <Field label="Title" required name="form_name" value={f.form_name} />
      <Field label="Type" required name="form_type" list="types" value={f.form_type} />
      <datalist id="types">
        {['General Member Recruitment', 'Workshop', 'Bootcamp', 'Sub-Executive Recruitment'].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </datalist>
      <Field label="Description" name="form_description" type="textarea" value={f.form_description} />
      <Field
        name="status"
        label="Status"
        choices={['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED']}
        value={f.status || 'DRAFT'}
      />
      <Field name="opening_time" label="Opens" type="datetime-local" value={f.opening_time} />
      <Field name="closing_time" label="Closes" type="datetime-local" value={f.closing_time} />
    </Edit>
  )
}
function Builder({ x = {}, save }) {
  return (
    <Edit clear={!x.field_id} submit={(v) => save({ ...v, field_id: x.field_id })}>
      <Field label="Question" name="label" required value={x.label} />
      <Field
        label="Type"
        name="field_type"
        choices={[
          'TEXT',
          'TEXTAREA',
          'EMAIL',
          'DATE',
          'NUMBER',
          'FILE',
          'RADIO',
          'CHECKBOX',
          'SELECT',
          'MULTI',
        ]}
        value={x.field_type || 'TEXT'}
      />
      <Field
        label="Choices, comma separated"
        name="options"
        value={x.options?.map((o) => o.option_value).join(', ')}
      />
      <Field label="Order" name="sort_order" type="number" value={x.sort_order || 0} />
      <Field
        label="Max length or number"
        name="limit"
        type="number"
        min="1"
        value={x.validation_rule?.limit}
      />
      <Field name="active" type="checkbox" label="Active" value={!x.field_id || x.status === 'ACTIVE'} />
      <Field name="required_flag" type="checkbox" label="Required" value={x.required_flag} />
    </Edit>
  )
}
function Question({ x, answer }) {
  const prior = answer?.value_json ?? answer?.value_text
  const choices = x.options.map((o) => o.option_value),
    name = 'f' + x.field_id,
    t = x.field_type
  if (['CHECKBOX', 'RADIO'].includes(t))
    return (
      <fieldset className="basis-full">
        <legend>
          {x.label}
          {x.required_flag ? ' *' : ''}
        </legend>
        {choices.map((v) => (
          <label className="mr-4" key={v}>
            <input
              type={t.toLowerCase()}
              name={name}
              defaultChecked={Array.isArray(prior) ? prior.includes(v) : prior === v}
              value={v}
              data-multi="yes"
            />{' '}
            {v}
          </label>
        ))}
      </fieldset>
    )
  if (t === 'FILE')
    return (
      <label>
        {x.label}
        {answer?.file_id && <FileLink id={answer.file_id}>Saved attachment</FileLink>}
        <input required={x.required_flag && !answer?.file_id} type="file" name={name} />
      </label>
    )
  return (
    <Field
      label={x.label}
      name={name}
      type={t.toLowerCase()}
      choices={t === 'MULTI' ? choices : t === 'SELECT' ? ['', ...choices] : undefined}
      multiple={t === 'MULTI'}
      required={x.required_flag}
      value={prior ?? (t === 'MULTI' ? [] : '')}
    />
  )
}
export default function FormManagement() {
  const { user } = useAuth()
  return (
    <Workspace title="Forms & applications" path={path}>
      {({ forms, applications }, run) => (
        <>
          {user.admin && (
            <Card title="New form">
              <Settings run={run} />
            </Card>
          )}
          {!forms.length && <p>No open forms.</p>}
          {forms.map((f) => {
            const draft = applications.find(
              (a) =>
                a.form_id === f.form_id && a.status === 'DRAFT' && a.applicant_user_id === user.user_id,
            )
            const previous = (x) =>
              draft?.answers?.find(
                (a) => a.field_id === x.field_id && a.field_type_snapshot === x.field_type,
              )
            const fields = f.fields.filter((x) => x.status === 'ACTIVE'),
              url = path + '/' + f.form_id
            return (
              <Card key={f.form_id} title={f.form_name}>
                <p>
                  {f.form_type} · {f.status}
                </p>
                <p>{f.form_description}</p>
                {user.admin && (
                  <>
                    <details>
                      <summary>Settings & publishing</summary>
                      <Settings f={f} run={run} />
                      {f.status !== 'ARCHIVED' && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            window.confirm('Archive this form and retain submissions?') &&
                            run(url + '/remove')
                          }
                        >
                          Archive form
                        </Button>
                      )}
                    </details>
                    {f.fields.map((x) => (
                      <details key={x.field_id}>
                        <summary>
                          {x.sort_order} · {x.label} · {x.status}
                        </summary>
                        <Builder x={x} save={(v) => run(url + '/fields', v)} />
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            window.confirm('Remove this question and keep historical answers?') &&
                            run(url + '/remove', { field_id: x.field_id })
                          }
                        >
                          Remove question
                        </Button>
                      </details>
                    ))}
                    <details>
                      <summary>Add question</summary>
                      <Builder save={(v) => run(url + '/fields', v)} />
                    </details>
                  </>
                )}
                <details>
                  <summary>{f.available ? (draft ? 'Continue draft' : 'Apply') : 'Preview'}</summary>
                  <fieldset disabled={!f.available}>
                    <Edit
                      key={draft?.updated_at || 'new'}
                      label="Submit application"
                      draftButton
                      submit={(v, d, intent) =>
                        run(url + '/apply', async () => {
                          const answers = {}
                          for (const x of fields) {
                            const k = 'f' + x.field_id,
                              t = x.field_type
                            answers[x.field_id] =
                              t === 'FILE'
                                ? v[k].size
                                  ? await upload(v[k])
                                  : (previous(x)?.file_id ?? null)
                                : ['MULTI', 'CHECKBOX'].includes(t)
                                  ? d.getAll(k)
                                  : v[k]
                          }
                          return { name: v.name, answers, draft: intent === 'draft' }
                        })
                      }
                    >
                      <Field
                        label="Full name"
                        value={draft?.applicant_name_snapshot}
                        required
                        name="name"
                      />
                      {fields.map((x) => (
                        <Question key={x.field_id} x={x} answer={previous(x)} />
                      ))}
                    </Edit>
                  </fieldset>
                </details>
              </Card>
            )
          })}
          <Card title={user.admin ? 'Application review' : 'My applications'}>
            {!applications.length && 'No submissions yet.'}
            {applications.map((x) => {
              const url = '/administration/applications/' + x.submission_id
              return (
                <details key={x.submission_id}>
                  <summary>
                    {x.form_name} · {x.applicant_name_snapshot} · {x.status}
                  </summary>
                  <p>{x.applicant_email_snapshot}</p>
                  {x.answers?.map((a) => (
                    <p key={a.answer_id}>
                      {a.field_label_snapshot} ·{' '}
                      {a.file_id ? <FileLink id={a.file_id}>Attachment</FileLink> : a.value_text}
                    </p>
                  ))}
                  {x.timeline?.map((h) => (
                    <p key={h.application_status_history_id}>
                      {new Date(h.created_at).toLocaleString()} · {h.to_status}
                    </p>
                  ))}
                  {x.reviews?.map((r) => (
                    <p key={r.application_review_id}>
                      {r.selection_status} · {r.remarks}
                    </p>
                  ))}
                  {user.admin && !['WITHDRAWN', 'DRAFT'].includes(x.status) && (
                    <Edit label="Record decision" submit={(v) => run(url, v)}>
                      <Field
                        label="Decision"
                        name="status"
                        choices={['REVIEWED', 'SELECTED', 'REJECTED']}
                      />
                      <Field label="Remarks" name="remarks" />
                    </Edit>
                  )}
                  {x.status === 'SUBMITTED' && x.applicant_user_id === user.user_id && (
                    <Button variant="danger" onClick={() => run(url, { status: 'WITHDRAWN' })}>
                      Withdraw
                    </Button>
                  )}
                </details>
              )
            })}
          </Card>
        </>
      )}
    </Workspace>
  )
}
