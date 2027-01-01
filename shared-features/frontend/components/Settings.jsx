import { Workspace, Edit, Field, Card } from './Workspace.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
function Template({ item, run }) {
  const { kind, scope, label, version } = item
  return (
    <details className="border-t border-edge py-3">
      <summary className="cursor-pointer text-ink">
        {label} · v{version}
      </summary>
      <p className="my-3 text-sm text-muted">
        {kind === 'certificate'
          ? 'Changes apply to future PDFs. Recipient details and certificate numbers are added automatically.'
          : 'Keep {{subject}} in the subject and both {{message}} and {{link}} in the body. Changes apply to new messages.'}
      </p>
      <Edit
        label="Publish revision"
        submit={(values) => run('/settings/templates', { kind, scope, version, ...values })}
      >
        {kind === 'certificate' ? (
          <>
            <Field required name="heading" label="Organization" value={item.heading} maxLength={42} />
            <Field required name="title" label="Title" value={item.title} maxLength={52} />
            <Field
              required
              name="intro"
              label="Recipient introduction"
              value={item.intro}
              maxLength={60}
            />
          </>
        ) : (
          <>
            <Field required name="subject" label="Subject" value={item.subject} maxLength={120} />
            <Field
              required
              name="body"
              label="Body"
              type="textarea"
              rows={5}
              value={item.body}
              maxLength={3000}
            />
          </>
        )}
      </Edit>
    </details>
  )
}
export default function Settings() {
  const { user, updateName } = useAuth()
  return (
    <Workspace path="/settings" title="Settings">
      {({ profile, templates, admins, mail, audit, smtp }, run) => (
        <>
          <Card title="My profile">
            <p>{user.email}</p>
            <Edit
              label="Update profile"
              submit={async (values) => {
                const saved = await run('/settings/profile', values)
                if (saved) updateName(values.full_name.trim())
                return saved
              }}
            >
              <Field
                required
                name="full_name"
                value={profile.full_name || user.fullName}
                label="Full name"
                maxLength={200}
              />
              <Field name="phone" label="Phone" type="tel" value={profile.phone} maxLength={50} />
              <Field
                name="date_of_birth"
                type="date"
                label="Date of birth"
                value={profile.date_of_birth}
              />
              <Field name="gender" label="Gender" value={profile.gender} maxLength={30} />
              <Field name="address_text" label="Address" value={profile.address_text} maxLength={500} />
            </Edit>
          </Card>
          {templates && (
            <>
              <Card title="Club administrators">
                <p className="break-words">{admins.map((a) => a.email).join(', ')}</p>
                <p>Only grant full access to an existing account whose owner you have verified.</p>
                <Edit
                  label="Change access"
                  clear
                  submit={(values) =>
                    window.confirm('Confirm ' + values.operation + ' for ' + values.email + '?') &&
                    run('/settings/access', values)
                  }
                >
                  <Field required name="email" label="Account email" type="email" />
                  <Field
                    name="operation"
                    label="Action"
                    choices={[
                      ['grant', 'Grant administrator'],
                      ['revoke', 'Revoke administrator'],
                    ]}
                  />
                </Edit>
              </Card>
              <Card title="Email and certificate templates">
                {templates.map((item) => (
                  <Template item={item} run={run} key={item.label + item.version} />
                ))}
              </Card>
              <Card title="Recent email">
                <p>
                  {smtp
                    ? 'SMTP configured. Check each delivery status below.'
                    : 'SMTP is off. Messages stay queued until delivery is configured.'}
                </p>
                {!mail.length && <p>No event or campaign messages yet.</p>}
                {mail.map((m) => (
                  <details key={m.message_id} className="break-words">
                    <summary className="cursor-pointer">
                      {m.status} · {m.to_email} · {m.subject}
                    </summary>
                    <p className="text-danger">{m.last_error}</p>
                    <p className="whitespace-pre-wrap">{m.body_text}</p>
                  </details>
                ))}
              </Card>
              <Card title="Recent activity">
                {audit.map((x) => (
                  <p className="break-words text-sm" key={x.audit_log_id}>
                    {new Date(x.created_at).toLocaleString()} · User {x.actor_user_id} · {x.module_name}{' '}
                    · {x.action} {x.entity_type}
                  </p>
                ))}
              </Card>
            </>
          )}
        </>
      )}
    </Workspace>
  )
}
