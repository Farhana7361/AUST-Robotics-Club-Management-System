import { useParams } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { Workspace, Card, Edit, Field } from '../../../shared-features/frontend/components/Workspace.jsx'
import Button from '../../../shared-features/frontend/components/Button.jsx'
export default function Station() {
  const { eventId } = useParams(),
    base = '/journey/' + eventId + '/'
  const video = useRef(),
    token = useRef(),
    [active, start] = useState(false),
    [error, fail] = useState('')
  useEffect(() => {
    if (!active) return
    let stopped = false,
      controls
    import('@zxing/browser')
      .then(async ({ BrowserQRCodeReader }) => {
        if (stopped) return
        controls = await new BrowserQRCodeReader().decodeFromVideoDevice(
          undefined,
          video.current,
          (value, err, ctl) => {
            if (value && !stopped) {
              token.current.value = value.getText()
              ctl.stop()
              start(false)
            }
          },
        )
        if (stopped) controls.stop()
      })
      .catch(() => {
        if (!stopped) {
          fail('Camera unavailable. Use a USB scanner or paste a token.')
          start(false)
        }
      })
    return () => {
      stopped = true
      controls?.stop()
    }
  }, [active])
  return (
    <Workspace title="QR station" path={base + 'station'}>
      {({ sessions, services }, run) => (
        <Card title="Validate a service or attendance">
          <Button
            variant="secondary"
            onClick={() => {
              fail('')
              start(!active)
            }}
          >
            {active ? 'Stop camera' : 'Scan with camera'}
          </Button>
          {error}
          <video ref={video} hidden={!active} className="max-w-full rounded-lg" muted playsInline />
          <Edit
            label="Confirm scan"
            submit={async (v) => {
              const [mode, key] = v.operation.split(':')
              const ok = await run(base + 'scan', {
                token: v.token,
                ...(mode === 'service' ? { service: key } : { session: key, out: mode === 'out' }),
              })
              if (ok) token.current.value = ''
              return ok
            }}
          >
            <Field
              required
              label="Operation"
              name="operation"
              choices={[
                ['', 'Select operation'],
                ...sessions.flatMap((s) => [
                  ['in:' + s.session_id, 'Check in · ' + s.name],
                  ['out:' + s.session_id, 'Check out · ' + s.name],
                ]),
                ...services.map((s) => ['service:' + s.event_service_id, s.name]),
              ]}
            />
            <label className="grid flex-1 gap-1">
              QR token
              <input name="token" required ref={token} autoComplete="off" />
            </label>
          </Edit>
        </Card>
      )}
    </Workspace>
  )
}
