import { useCallback, useEffect, useState } from 'react'
import { Download, FileText, Plus, RefreshCw } from 'lucide-react'
import documentApi from '../services/documentApi.js'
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

function DocumentTemplatesContent() {
  const toast = useToast()
  const [activeTab, setActiveTab] = useState('generated')
  const [templates, setTemplates] = useState([])
  const [generated, setGenerated] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [tplOpen, setTplOpen] = useState(false)
  const [tplForm, setTplForm] = useState({
    template_key: '',
    template_name: '',
    module_scope: 'SHARED',
    document_type: 'CERTIFICATE',
    template_html: '',
  })

  const [genOpen, setGenOpen] = useState(false)
  const [genForm, setGenForm] = useState({
    source_module: 'SHARED',
    source_entity_type: 'GENERIC',
    source_entity_id: '1',
    title: 'Certificate of Appreciation',
    recipient_name: '',
    body_line: 'For dedicated contribution to AUST Robotics Club.',
    certificate_number: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [tplRes, genRes] = await Promise.all([
        documentApi.listTemplates(),
        documentApi.listGenerated({ limit: 50 }),
      ])
      setTemplates(tplRes?.data || [])
      setGenerated(genRes?.data || [])
    } catch (err) {
      setError(err?.message || 'Failed to load documents.')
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

  async function handleCreateTemplate(event) {
    event.preventDefault()
    try {
      await documentApi.createTemplate(tplForm)
      toast.success('Document template created.')
      setTplOpen(false)
      setTplForm({ template_key: '', template_name: '', module_scope: 'SHARED', document_type: 'CERTIFICATE', template_html: '' })
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to create template.')
    }
  }

  async function handleGenerate(event) {
    event.preventDefault()
    try {
      await documentApi.generate({
        source_module: genForm.source_module,
        source_entity_type: genForm.source_entity_type,
        source_entity_id: Number(genForm.source_entity_id),
        title: genForm.title,
        recipient_name: genForm.recipient_name,
        body_lines: genForm.body_line ? [genForm.body_line] : [],
        certificate_number: genForm.certificate_number || undefined,
      })
      toast.success('PDF document generated and saved to infra_files.')
      setGenOpen(false)
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to generate document.')
    }
  }

  async function handleDownload(row) {
    try {
      const { blob } = await documentApi.download(row.generated_document_id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = row.file_name || `document-${row.generated_document_id}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(err?.message || 'Failed to download document.')
    }
  }

  const generatedColumns = [
    { key: 'file_name', header: 'Document', render: (r) => <span className="font-medium text-ink">{r.file_name}</span> },
    { key: 'source', header: 'Source', render: (r) => <Badge variant="info">{r.source_module}</Badge> },
    { key: 'entity', header: 'Entity', render: (r) => <span className="font-mono text-xs text-muted">{r.source_entity_type} #{r.source_entity_id}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge variant="success">{r.status}</Badge> },
    {
      key: 'download',
      header: 'File',
      render: (r) => (
        <Button variant="ghost" size="sm" onClick={() => handleDownload(r)}>
          <Download size={14} className="text-brand-400" />
          PDF
        </Button>
      ),
    },
  ]

  const templateColumns = [
    { key: 'template_key', header: 'Key', render: (r) => <span className="font-mono text-xs text-ink">{r.template_key}</span> },
    { key: 'template_name', header: 'Name' },
    { key: 'module_scope', header: 'Scope', render: (r) => <Badge variant="info">{r.module_scope}</Badge> },
    { key: 'version_no', header: 'Version', render: (r) => <span className="font-mono text-xs">v{r.version_no}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge variant="success">{r.status}</Badge> },
  ]

  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        eyebrow="Shared / Core"
        title="Documents & Certificates"
        description="Reusable document templates and generated PDFs backed by infra_document_templates, infra_generated_documents, and infra_files."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={load} loading={loading}>
              <RefreshCw size={15} />
              Refresh
            </Button>
            <PermissionGate permission="documents.manage">
              <Button variant="secondary" size="sm" onClick={() => setTplOpen(true)}>
                <Plus size={15} />
                New template
              </Button>
            </PermissionGate>
            <PermissionGate permission="documents.generate">
              <Button size="sm" onClick={() => setGenOpen(true)}>
                <FileText size={15} />
                Generate PDF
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
          { id: 'generated', label: 'Generated Documents', count: generated.length },
          { id: 'templates', label: 'Templates', count: templates.length },
        ]}
      />

      {loading ? (
        <Loader label="Loading documents" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : activeTab === 'generated' ? (
        generated.length ? (
          <DataTable columns={generatedColumns} rows={generated.map((r) => ({ ...r, id: r.generated_document_id }))} />
        ) : (
          <EmptyState icon={FileText} title="No generated documents" description="Generate a certificate or PDF to see it here." />
        )
      ) : templates.length ? (
        <DataTable columns={templateColumns} rows={templates.map((r) => ({ ...r, id: r.document_template_id }))} />
      ) : (
        <EmptyState icon={FileText} title="No document templates" description="Create a reusable template for certificates or letters." />
      )}

      <Modal open={tplOpen} title="Create document template" onClose={() => setTplOpen(false)}>
        <form onSubmit={handleCreateTemplate} className="flex flex-col gap-4">
          <Input
            id="tpl-key"
            label="Template key"
            required
            placeholder="e.g. EXEC_PANEL_CERT"
            value={tplForm.template_key}
            onChange={(e) => setTplForm((p) => ({ ...p, template_key: e.target.value }))}
          />
          <Input
            id="tpl-name"
            label="Template name"
            required
            value={tplForm.template_name}
            onChange={(e) => setTplForm((p) => ({ ...p, template_name: e.target.value }))}
          />
          <Select
            id="tpl-scope"
            label="Module scope"
            value={tplForm.module_scope}
            options={[
              { value: 'SHARED', label: 'Shared' },
              { value: 'ADMINISTRATION', label: 'Administration' },
              { value: 'EVENT', label: 'Event Management' },
            ]}
            onChange={(e) => setTplForm((p) => ({ ...p, module_scope: e.target.value }))}
          />
          <Textarea
            id="tpl-html"
            label="Template notes / HTML (optional)"
            value={tplForm.template_html}
            onChange={(e) => setTplForm((p) => ({ ...p, template_html: e.target.value }))}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setTplOpen(false)}>Cancel</Button>
            <Button type="submit">Create template</Button>
          </div>
        </form>
      </Modal>

      <Modal open={genOpen} title="Generate PDF document" onClose={() => setGenOpen(false)}>
        <form onSubmit={handleGenerate} className="flex flex-col gap-4">
          <Input
            id="gen-title"
            label="Document title"
            required
            value={genForm.title}
            onChange={(e) => setGenForm((p) => ({ ...p, title: e.target.value }))}
          />
          <Input
            id="gen-recipient"
            label="Recipient name"
            required
            value={genForm.recipient_name}
            onChange={(e) => setGenForm((p) => ({ ...p, recipient_name: e.target.value }))}
          />
          <Textarea
            id="gen-body"
            label="Body text"
            value={genForm.body_line}
            onChange={(e) => setGenForm((p) => ({ ...p, body_line: e.target.value }))}
          />
          <Input
            id="gen-cert-no"
            label="Certificate / reference number (optional)"
            value={genForm.certificate_number}
            onChange={(e) => setGenForm((p) => ({ ...p, certificate_number: e.target.value }))}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button type="submit">Generate PDF</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function DocumentTemplates() {
  return (
    <PermissionGate permission="documents.read" showDeniedState>
      <DocumentTemplatesContent />
    </PermissionGate>
  )
}

export default DocumentTemplates
