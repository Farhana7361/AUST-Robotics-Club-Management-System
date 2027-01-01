import {
  Workspace,
  Edit,
  Field,
  Card,
  FileLink,
} from '../../../shared-features/frontend/components/Workspace.jsx'
import Button from '../../../shared-features/frontend/components/Button.jsx'
export function Awards() {
  return (
    <Workspace path="/awards" title="Panel certificates">
      {(list) => (
        <Card>
          {!list.length && 'No certificates available.'}
          {list.map((x) => (
            <p key={x.file_id}>
              {x.member_name_snapshot} · {x.position_snapshot} · {x.term_snapshot} ·{' '}
              <FileLink id={x.file_id} />
            </p>
          ))}
        </Card>
      )}
    </Workspace>
  )
}
export default function AdministrationHome() {
  return (
    <Workspace path="/me" title="Club administration">
      {(user, run) => (
        <>
          <Card title="Administration tools">
            <div className="actions">
              {[
                ['forms', 'Forms & reviews'],
                ['tasks', 'Team tasks'],
                ...(user.admin
                  ? [
                      ['panels', 'Executive panels'],
                      ['members', 'Member history'],
                      ['bulk-email', 'Email campaigns'],
                    ]
                  : []),
              ].map(([k, n]) => (
                <Button variant="secondary" key={k} to={'/administration/' + k}>
                  {n}
                </Button>
              ))}
            </div>
          </Card>
          {user.admin && (
            <Card title="Add or link an official member">
              <p>
                Confirm this account belongs to the member before linking. Use the existing code and
                matching email for an unlinked member.
              </p>
              <Edit clear label="Link account" submit={(v) => run('/administration/members/link', v)}>
                <Field name="code" label="Member code" required />
                <Field name="name" label="Official name" required />
                <Field name="email" type="email" label="Account email" required />
              </Edit>
            </Card>
          )}
        </>
      )}
    </Workspace>
  )
}
