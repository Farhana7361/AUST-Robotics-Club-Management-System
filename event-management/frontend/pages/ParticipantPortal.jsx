import { Workspace, Card, FileLink } from '../../../shared-features/frontend/components/Workspace.jsx'
import Button from '../../../shared-features/frontend/components/Button.jsx'
export default function ParticipantPortal() {
  return (
    <Workspace path="/journey/portal" title="My events">
      {({ events, staff, registrations }) => (
        <>
          {staff.length > 0 && (
            <Card title="Staff stations">
              {staff.map((x) => (
                <Button key={x.event_id} to={'/events/' + x.event_id + '/station'}>
                  Scan · {x.name}
                </Button>
              ))}
            </Card>
          )}
          <Card title="Open registration">
            {events
              .filter((e) => !registrations.some((r) => r.event_id === e.event_id))
              .map((e) => (
                <div className="row actions" key={e.event_id}>
                  <h3 className="flex-1">{e.name}</h3>
                  {e.venue}{' '}
                  <Button size="sm" to={'/events/' + e.event_id + '/register'}>
                    Register
                  </Button>
                </div>
              ))}
            {!events.some((e) => !registrations.some((r) => r.event_id === e.event_id)) &&
              'No new events open right now.'}
          </Card>
          {!registrations.length && <p>No registrations yet.</p>}
          {registrations.map((x) => (
            <Card key={x.registration_id} title={x.name}>
              {x.status === 'DRAFT' && (
                <Button to={'/events/' + x.event_id + '/register'}>Continue registration</Button>
              )}
              <p className="text-brand-300">
                {x.status} · {x.registration_number}
              </p>
              {x.image && (
                <div className="actions">
                  <img src={x.image} width="196" alt="Your personal entry QR" />
                  <p>Show this QR at check-in and service desks. Keep it private.</p>
                </div>
              )}
              {x.segments.map((s, i) => (
                <p key={i} className="row">
                  {[
                    s.name,
                    s.participation_status,
                    s.position_rank && 'Rank ' + s.position_rank,
                    s.score && 'Score ' + s.score,
                    s.marks && 'Marks ' + s.marks,
                    s.time_value && 'Time ' + s.time_value,
                    s.textual_result,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ))}
              {x.attendance.map((s, i) => (
                <p key={i}>
                  {s.name} · {s.status}
                </p>
              ))}
              {x.certificates.map((s, i) => (
                <p key={i}>
                  {s.eligibility_type} · {s.status || (s.eligible ? 'Eligible' : s.reason)}{' '}
                  {s.file_id && <FileLink id={s.file_id} />}
                </p>
              ))}
            </Card>
          ))}
        </>
      )}
    </Workspace>
  )
}
