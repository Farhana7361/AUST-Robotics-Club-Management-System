import { Workspace, Edit, Field, Card } from '../../../shared-features/frontend/components/Workspace.jsx'
const path = '/administration/campaigns'
export default function BulkEmail() {
  return (
    <Workspace title="Email campaigns" path={path}>
      {({ forms, campaigns }, run) => (
        <>
          <Card title="New campaign">
            <p>
              Choose a form to filter applicants by status. Active members receive messages independently
              of application status.
            </p>
            <Edit
              clear
              label="Queue campaign"
              submit={(v) => window.confirm('Queue email for this group?') && run(path, v)}
            >
              <Field
                label="Audience"
                name="form"
                choices={[['', 'Active members'], ...forms.map((f) => [f.form_id, f.form_name])]}
              />
              <Field
                label="Application status"
                name="group"
                choices={['ALL', 'SUBMITTED', 'REVIEWED', 'SELECTED', 'REJECTED']}
              />
              <Field label="Limit to emails (optional)" name="selected" placeholder="Comma separated" />
              <Field
                label="Category"
                name="type"
                choices={['Confirmation', 'Selection', 'Rejection', 'Reminder', 'Notice']}
              />
              <Field label="Subject" name="subject" required />
              <Field label="Message" type="textarea" name="message" required />
            </Edit>
          </Card>
          <Card title="Delivery history">
            {!campaigns.length && 'No campaigns yet.'}
            {campaigns.map((x) => (
              <details key={x.email_campaign_id}>
                <summary>
                  {x.campaign_name} · {x.status} ·{' '}
                  {x.recipients?.filter((r) => r.status === 'SENT').length || 0} sent ·{' '}
                  {x.recipients?.filter((r) => r.status === 'FAILED').length || 0} failed ·{' '}
                  {x.recipients?.length || 0} total
                </summary>
                {x.recipients?.map((r) => (
                  <p key={r.email}>
                    {r.email} · {r.status}
                  </p>
                ))}
              </details>
            ))}
          </Card>
        </>
      )}
    </Workspace>
  )
}
