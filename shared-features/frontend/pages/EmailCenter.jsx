import { useCallback, useEffect, useState } from 'react'
import { Mail, Plus, RefreshCw, RotateCcw, Send } from 'lucide-react'
import emailApi from '../services/emailApi.js'
import { useToast } from '../components/Toast.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PermissionGate from '../components/PermissionGate.jsx'
import Tabs from '../components/Tabs.jsx'
import Button from '../components/Button.jsx'
import Badge from '../components/Badge.jsx'
import DataTable from '../components/DataTable.jsx'
import Input from '../components/Input.jsx'
import Select from '../components/Select.jsx'
import Textarea from '../components/Textarea.jsx'
import Modal from '../components/Modal.jsx'
import Loader from '../components/Loader.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'

function EmailCenterContent() {
  const toast = useToast()
  const [activeTab, setActiveTab] = useState('messages')
  const [messages, setMessages] = useState([])
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [sendOpen, setSendOpen] = useState(false)
  const [sendForm, setSendForm] = useState({ to_email: '', subject: '', body_text: '' })

  const [tplOpen, setTplOpen] = useState(false)
  const [tplForm, setTplForm] = useState({ template_key: '', name: '', module_scope: 'SHARED', subject_template: '', body_text: '' })

  const [attemptsModal, setAttemptsModal] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [msgRes, tplRes] = await Promise.all([
        emailApi.listMessages({ limit: 50 }),
        emailApi.listTemplates(),
      ])
      setMessages(msgRes?.data || [])
      setTemplates(tplRes?.data || [])
    } catch (err) {
      setError(err?.message || 'Failed to load email center.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function handleSend(event) {
    event.preventDefault()
    try {
      await emailApi.sendMessage({ ...sendForm, source_module: 'SHARED', send_immediately: true })
      toast.success('Email processed.')
      setSendOpen(false)
      setSendForm({ to_email: '', subject: '', body_text: '' })
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to send email.')
    }
  }

  async function handleCreateTemplate(event) {
    event.preventDefault()
    try {
      await emailApi.createTemplate(tplForm)
      toast.success('Email template created.')
      setTplOpen(false)
      setTplForm({ template_key: '', name: '', module_scope: 'SHARED', subject_template: '', body_text: '' })
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to create template.')
    }
  }

  async function handleRetry(messageId) {
    try {
      await emailApi.retryMessage(messageId)
      toast.success('Retry attempt completed.')
      load()
    } catch (err) {
      toast.error(err?.message || 'Retry failed.')
    }
  }

  async function handleInspectAttempts(messageId) {
    try {
      const res = await emailApi.getMessage(messageId)
      setAttemptsModal(res?.data || null)
    } catch (err) {
      toast.error(err?.message || 'Failed to load delivery logs.')
    }
  }

  const msgColumns = [
    { key: 'to_email', header: 'Recipient', render: (r) => <span className="font-mono text-xs text-ink">{r.to_email}</span> },
    { key: 'subject', header: 'Subject' },
    { key: 'source_module', header: 'Source', render: (r) => <Badge variant="info">{r.source_module}</Badge> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.status === 'SENT' ? 'success' : r.status === 'FAILED' ? 'danger' : 'warning'}>
          {r.status}
        </Badge>
      ),
    },
    { key: 'attempt_count', header: 'Attempts' },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => handleInspectAttempts(r.message_id)}>Logs</Button>
          {r.status !== 'SENT' && (
            <PermissionGate permission="email.send">
              <Button variant="ghost" size="sm" onClick={() => handleRetry(r.message_id)}>
                <RotateCcw size={14} />
              </Button>
            </PermissionGate>
          )}
        </div>
      ),
    },
  ]

  const tplColumns = [
    { key: 'template_key', header: 'Key', render: (r) => <span className="font-mono text-xs text-ink">{r.template_key}</span> },
    { key: 'name', header: 'Name' },
    { key: 'module_scope', header: 'Scope', render: (r) => <Badge variant="info">{r.module_scope}</Badge> },
    { key: 'version_no', header: 'Version', render: (r) => <span className="font-mono text-xs">v{r.version_no}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge variant="success">{r.status}</Badge> },
  ]

  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        eyebrow="Shared / Core"
        title="Email Center"
        description="Shared email templates, message queue, provider delivery logs, and retry controls."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={load} loading={loading}>
              <RefreshCw size={15} />
              Refresh
            </Button>
            <PermissionGate permission="email.manage">
              <Button variant="secondary" size="sm" onClick={() => setTplOpen(true)}>
                <Plus size={15} />
                New template
              </Button>
            </PermissionGate>
            <PermissionGate permission="email.send">
              <Button size="sm" onClick={() => setSendOpen(true)}>
                <Send size={15} />
                Send email
              </Button>
            </PermissionGate>
          </>
        }
      />

      <Tabs
        className="mb-6"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'messages', label: 'Messages & Queue', count: messages.length, icon: Mail },
          { id: 'templates', label: 'Templates', count: templates.length },
        ]}
      />

      {loading ? (
        <Loader label="Loading email center" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : activeTab === 'messages' ? (
        messages.length ? (
          <DataTable columns={msgColumns} rows={messages.map((r) => ({ ...r, id: r.message_id }))} />
        ) : (
          <EmptyState icon={Mail} title="No email messages yet" description="Send an email or trigger a notification to see delivery logs." />
        )
      ) : templates.length ? (
        <DataTable columns={tplColumns} rows={templates.map((r) => ({ ...r, id: r.template_id }))} />
      ) : (
        <EmptyState icon={Mail} title="No email templates yet" description="Create reusable templates for Event and Administration workflows." />
      )}

      <Modal open={sendOpen} title="Send email" onClose={() => setSendOpen(false)}>
        <form onSubmit={handleSend} className="flex flex-col gap-4">
          <Input
            id="email-to"
            label="Recipient email"
            type="email"
            required
            value={sendForm.to_email}
            onChange={(e) => setSendForm((p) => ({ ...p, to_email: e.target.value }))}
          />
          <Input
            id="email-subject"
            label="Subject"
            required
            value={sendForm.subject}
            onChange={(e) => setSendForm((p) => ({ ...p, subject: e.target.value }))}
          />
          <Textarea
            id="email-body"
            label="Message body"
            required
            value={sendForm.body_text}
            onChange={(e) => setSendForm((p) => ({ ...p, body_text: e.target.value }))}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSendOpen(false)}>Cancel</Button>
            <Button type="submit">Send</Button>
          </div>
        </form>
      </Modal>

      <Modal open={tplOpen} title="Create email template" onClose={() => setTplOpen(false)}>
        <form onSubmit={handleCreateTemplate} className="flex flex-col gap-4">
          <Input
            id="etpl-key"
            label="Template key"
            required
            placeholder="e.g. WELCOME_MEMBER"
            value={tplForm.template_key}
            onChange={(e) => setTplForm((p) => ({ ...p, template_key: e.target.value }))}
          />
          <Input
            id="etpl-name"
            label="Name"
            required
            value={tplForm.name}
            onChange={(e) => setTplForm((p) => ({ ...p, name: e.target.value }))}
          />
          <Select
            id="etpl-scope"
            label="Module scope"
            value={tplForm.module_scope}
            options={[
              { value: 'SHARED', label: 'Shared' },
              { value: 'ADMINISTRATION', label: 'Administration' },
              { value: 'EVENT', label: 'Event Management' },
            ]}
            onChange={(e) => setTplForm((p) => ({ ...p, module_scope: e.target.value }))}
          />
          <Input
            id="etpl-subject"
            label="Subject template"
            required
            placeholder="Welcome {{name}}"
            value={tplForm.subject_template}
            onChange={(e) => setTplForm((p) => ({ ...p, subject_template: e.target.value }))}
          />
          <Textarea
            id="etpl-body"
            label="Body text template"
            value={tplForm.body_text}
            onChange={(e) => setTplForm((p) => ({ ...p, body_text: e.target.value }))}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setTplOpen(false)}>Cancel</Button>
            <Button type="submit">Create template</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(attemptsModal)}
        title="Delivery attempts"
        onClose={() => setAttemptsModal(null)}
      >
        {attemptsModal && (
          <div className="flex flex-col gap-3 text-xs">
            <p className="text-muted">
              To: <span className="font-mono text-ink">{attemptsModal.message?.to_email}</span>
            </p>
            {attemptsModal.attempts?.length ? (
              attemptsModal.attempts.map((a) => (
                <div key={a.delivery_attempt_id} className="rounded-sm border border-edge-subtle bg-surface-1 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-ink">Attempt #{a.attempt_no} · {a.provider}</span>
                    <Badge variant={a.status === 'SENT' ? 'success' : 'danger'}>{a.status}</Badge>
                  </div>
                  {a.provider_message_id && (
                    <p className="mt-1 font-mono text-faint">ID: {a.provider_message_id}</p>
                  )}
                  {a.error_message && <p className="mt-1 text-danger">{a.error_message}</p>}
                </div>
              ))
            ) : (
              <p className="text-subtle">No delivery attempts recorded yet.</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}

function EmailCenter() {
  return (
    <PermissionGate permission="email.read" showDeniedState>
      <EmailCenterContent />
    </PermissionGate>
  )
}

export default EmailCenter
