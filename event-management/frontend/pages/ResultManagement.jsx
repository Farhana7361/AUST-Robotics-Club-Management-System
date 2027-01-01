import { useParams } from 'react-router-dom'
import { Workspace, Card, Edit, Field } from '../../../shared-features/frontend/components/Workspace.jsx'
import Button from '../../../shared-features/frontend/components/Button.jsx'
function Segment({ s = {}, save }) {
  return (
    <Edit submit={(v) => save({ ...v, segment_id: s.segment_id })} clear={!s.segment_id}>
      <Field label="Segment" name="name" value={s.name} required />
      <Field label="Description" name="description" value={s.description} />
      <Field label="Capacity" name="capacity" type="number" min="1" value={s.capacity} />
      <Field label="Order" name="order" type="number" min="1" value={s.rules?.order || 1} />
      <Field
        label="Active"
        name="active"
        type="checkbox"
        value={!s.segment_id || s.status === 'ACTIVE'}
      />
    </Edit>
  )
}
export default function ResultManagement() {
  const { eventId } = useParams(),
    base = '/journey/' + eventId + '/',
    url = '/events/' + eventId
  return (
    <Workspace title="Event operations" path={base + 'control'}>
      {({ event, segments, services, people, entries, notices }, run) => (
        <>
          <div className="actions">
            <Button to={url} variant="secondary">
              ← {event.name}
            </Button>
            <Button to={url + '/station'}>Scan QR</Button>
          </div>
          <Card title="Segments & limits">
            <Edit submit={(v) => run(base + 'settings', v)}>
              <Field
                label="Event capacity"
                name="capacity"
                type="number"
                min="1"
                value={event.configuration?.capacity}
              />
              <Field
                type="checkbox"
                name="singleSegment"
                value={event.configuration?.singleSegment}
                label="One segment per person"
              />
            </Edit>
            {segments.map((s) => (
              <details key={s.segment_id}>
                <summary>
                  {s.name} · {s.status}
                </summary>
                <Segment s={s} save={(v) => run(base + 'segments', v)} />
              </details>
            ))}
            <details>
              <summary>Add segment</summary>
              <Segment save={(v) => run(base + 'segments', v)} />
            </details>
          </Card>
          <Card title="Registration decisions">
            {!people.length && 'No registrations yet.'}
            {people.map((r) => (
              <div key={r.registration_id} className="row actions">
                <span className="flex-1">
                  {r.display_name_snapshot} · {r.status}
                </span>
                {{ PENDING: ['APPROVED', 'REJECTED'], APPROVED: ['COMPLETED', 'CANCELLED'] }[
                  r.status
                ]?.map((status) => (
                  <Button
                    key={status}
                    variant="secondary"
                    size="sm"
                    onClick={() => run(base + 'registration/' + r.registration_id, { status })}
                  >
                    {status}
                  </Button>
                ))}
                {r.status === 'APPROVED' && (
                  <details>
                    <summary>QR · {r.qr_status}</summary>
                    <Edit label="Replace QR" submit={(v) => run(base + 'qr/' + r.registration_id, v)}>
                      <Field type="datetime-local" label="Expires" name="expires" />
                    </Edit>
                    <Button
                      variant="danger"
                      onClick={() => run(base + 'qr/' + r.registration_id, { revoke: true })}
                    >
                      Revoke
                    </Button>
                  </details>
                )}
              </div>
            ))}
          </Card>
          <Card title="Event services">
            {services.map((s) => (
              <div key={s.event_service_id} className="actions">
                {s.name} · {s.multi_use ? 'Repeatable' : 'Single use'}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => run(base + 'services', { service: s.event_service_id })}
                >
                  {s.active ? 'Disable' : 'Enable'}
                </Button>
              </div>
            ))}
            <Edit clear label="Add service" submit={(v) => run(base + 'services', v)}>
              <Field required label="Service name" name="name" />
              <Field label="Allow repeat use" name="multi" type="checkbox" />
            </Edit>
          </Card>
          <Card title="Results & revisions">
            {!entries.length && 'Approve a registration with a segment to enter results.'}
            {entries.map((x) => (
              <details key={x.registration_segment_id}>
                <summary>
                  {x.name} · {x.display_name_snapshot} · {x.result_status || 'No result'}
                </summary>
                <Edit
                  key={x.history.length}
                  submit={(v) => run(base + 'result/' + x.registration_segment_id, v)}
                >
                  {['score', 'marks', 'time_value', 'position_rank', 'textual_result', 'reason'].map(
                    (k) => (
                      <Field
                        key={k}
                        name={k}
                        label={k.replace('_', ' ')}
                        value={x[k]}
                        required={k === 'reason' && !!x.result_status}
                      />
                    ),
                  )}
                  <Field
                    name="status"
                    label="Status"
                    choices={[
                      'DRAFT',
                      'FINALIZED',
                      'PUBLISHED',
                      ...(x.result_status ? ['WITHDRAWN'] : []),
                    ]}
                    value={x.result_status || 'DRAFT'}
                  />
                </Edit>
                {x.history.map((h) => (
                  <p key={h.result_revision_id} className="row">
                    {new Date(h.created_at).toLocaleString()} · {h.reason} · {h.new_result.result_status}{' '}
                    ·{' '}
                    {['score', 'marks', 'time_value', 'position_rank', 'textual_result']
                      .filter((k) => h.new_result[k] != null)
                      .map((k) => k + ' ' + h.new_result[k])
                      .join(' · ')}
                  </p>
                ))}
              </details>
            ))}
          </Card>
          <Card title="Recent notifications">
            {!notices.length && 'No messages.'}
            {notices.map((n, i) => (
              <p key={i}>
                #{n.registration_id} · {n.notification_type} · {n.status} ·{' '}
                {new Date(n.triggered_at).toLocaleString()}
              </p>
            ))}
          </Card>
        </>
      )}
    </Workspace>
  )
}
