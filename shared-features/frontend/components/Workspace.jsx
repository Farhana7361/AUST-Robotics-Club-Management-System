import { useEffect, useState } from 'react'
import Button from './Button.jsx'
import Loader from './Loader.jsx'
import api from '../services/apiClient.js'
import './workspace.css'
function message(e) {
  try {
    return JSON.parse(e.message).error || e.message
  } catch {
    return e.message
  }
}
export function Workspace({ path, title, children }) {
  const [data, set] = useState(null),
    [error, fail] = useState(''),
    [notice, say] = useState(''),
    [busy, wait] = useState(false),
    [nonce, retry] = useState(0)
  useEffect(() => {
    let alive = true
    api
      .get(path)
      .then((d) => {
        if (alive) {
          set(d)
          fail('')
        }
      })
      .catch((e) => {
        if (alive) fail(message(e))
      })
    return () => {
      alive = false
    }
  }, [path, nonce])
  async function run(url, body = {}) {
    if (busy) return false
    wait(true)
    fail('')
    say('')
    try {
      const payload = typeof body === 'function' ? await body() : body
      const result = await api.post(url, payload)
      say(result?.message || 'Saved successfully')
      retry((n) => n + 1)
      return true
    } catch (e) {
      fail(message(e))
      return false
    } finally {
      wait(false)
    }
  }
  return (
    <section className="club space-y-5">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl">{title}</h1>
        <Button size="sm" variant="secondary" onClick={() => retry((n) => n + 1)}>
          Refresh
        </Button>
      </header>
      {(error || notice) && (
        <div
          className={
            'sticky top-16 z-20 bg-surface-2 p-3 rounded-sm border border-edge ' +
            (error ? 'text-danger' : 'text-brand-300')
          }
          role="status"
        >
          <button
            className="float-right"
            onClick={() => {
              fail('')
              say('')
            }}
            aria-label="Dismiss"
          >
            ×
          </button>
          {error || notice}
        </div>
      )}
      {data ? (
        <fieldset className="min-w-0 space-y-5" disabled={busy}>
          {children(data, run)}
        </fieldset>
      ) : (
        !error && <Loader label="Loading records" />
      )}
    </section>
  )
}
export function Card({ title, children }) {
  return (
    <article className="space-y-3 rounded-lg border border-edge bg-surface-1 p-4 sm:p-6">
      {title && <h2 className="text-xl text-ink">{title}</h2>}
      {children}
    </article>
  )
}
export function Edit({ children, label = 'Save', submit, clear = false, draftButton = false }) {
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const f = e.currentTarget,
          d = new FormData(f)
        const v = Object.fromEntries(d)
        for (const x of f.elements) {
          if (x.type === 'checkbox' && x.name && !x.dataset.multi) v[x.name] = x.checked
          if (x.type === 'datetime-local' && x.value) v[x.name] = new Date(x.value).toISOString()
        }
        if ((await submit(v, d, e.nativeEvent.submitter?.value)) && clear) f.reset()
      }}
      className="flex flex-wrap items-end gap-3"
    >
      {children}
      <Button type="submit">{label}</Button>
      {draftButton && (
        <Button variant="secondary" type="submit" formNoValidate value="draft">
          Save draft
        </Button>
      )}
    </form>
  )
}
export function Field({ name, label, type = 'text', value, choices, required, ...props }) {
  const v =
    type === 'datetime-local' && value
      ? new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
      : (value ?? '')
  const common = { name, required, defaultValue: v, ...props }
  return (
    <label
      className={
        type === 'checkbox'
          ? 'inline-flex items-center gap-2 py-2'
          : 'grid min-w-0 flex-1 basis-44 gap-1'
      }
    >
      {label}
      {required ? ' *' : ''}
      {choices ? (
        <select {...common}>
          {choices.map((x) =>
            Array.isArray(x) ? (
              <option key={x[0]} value={x[0]}>
                {x[1]}
              </option>
            ) : (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
      ) : type === 'checkbox' ? (
        <input type="checkbox" name={name} defaultChecked={!!value} />
      ) : type === 'textarea' ? (
        <textarea {...common} />
      ) : (
        <input type={type} {...common} />
      )}
    </label>
  )
}
export function FileLink({ id, children }) {
  return (
    <a
      className="text-brand-300 underline"
      href={(import.meta.env.VITE_API_BASE_URL || '/api') + '/files/' + id}
    >
      {children || 'Download PDF'}
    </a>
  )
}
