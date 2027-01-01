import { useCallback, useEffect, useState } from 'react'
import { Eye, Filter, RefreshCw, ScrollText } from 'lucide-react'
import auditApi from '../services/auditApi.js'
import usePagination from '../hooks/usePagination.js'
import PageHeader from '../components/PageHeader.jsx'
import PermissionGate from '../components/PermissionGate.jsx'
import Card from '../components/Card.jsx'
import Input from '../components/Input.jsx'
import Select from '../components/Select.jsx'
import Button from '../components/Button.jsx'
import Badge from '../components/Badge.jsx'
import DataTable from '../components/DataTable.jsx'
import Loader from '../components/Loader.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import Pagination from '../components/Pagination.jsx'
import Modal from '../components/Modal.jsx'

const MODULE_OPTIONS = [
  { value: '', label: 'All modules' },
  { value: 'SHARED', label: 'Shared / Core' },
  { value: 'EVENT', label: 'Event Management' },
  { value: 'ADMINISTRATION', label: 'Administration' },
]

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString()
}

function AuditLogsContent() {
  const { page, limit, setPage, reset } = usePagination(1, 25)
  const [filters, setFilters] = useState({ module_name: '', entity_type: '', action: '' })
  const [appliedFilters, setAppliedFilters] = useState({ module_name: '', entity_type: '', action: '' })
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await auditApi.list({ ...appliedFilters, page, limit })
      setRows(res?.data || [])
      setMeta(res?.pagination || { page, totalPages: 1, total: 0 })
    } catch (err) {
      setError(err?.message || 'Failed to load audit logs.')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [appliedFilters, page, limit])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  function handleApplyFilters(event) {
    event.preventDefault()
    setAppliedFilters(filters)
    reset()
  }

  function handleReset() {
    const empty = { module_name: '', entity_type: '', action: '' }
    setFilters(empty)
    setAppliedFilters(empty)
    reset()
  }

  const columns = [
    {
      key: 'created_at',
      header: 'Time',
      render: (row) => <span className="font-mono text-xs text-subtle">{formatDate(row.created_at)}</span>,
    },
    {
      key: 'module_name',
      header: 'Module',
      render: (row) => <Badge variant="info">{row.module_name}</Badge>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => <span className="font-mono text-xs text-ink">{row.action}</span>,
    },
    {
      key: 'entity',
      header: 'Entity',
      render: (row) => (
        <span className="text-xs text-muted">
          {row.entity_type}
          {row.entity_id ? ` #${row.entity_id}` : ''}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (row) => (
        <span className="text-xs text-muted">
          {row.actor_name || row.actor_email || (row.actor_user_id ? `User #${row.actor_user_id}` : 'System')}
        </span>
      ),
    },
    {
      key: 'details',
      header: 'Details',
      render: (row) => (
        <Button variant="ghost" size="sm" onClick={() => setSelected(row)}>
          <Eye size={14} />
          Inspect
        </Button>
      ),
    },
  ]

  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        eyebrow="Shared / Core"
        title="Audit Logs"
        description="System-wide record of security, identity, document, email, and module mutations."
        actions={
          <Button variant="secondary" size="sm" onClick={load} loading={loading}>
            <RefreshCw size={15} />
            Refresh
          </Button>
        }
      />

      <Card className="mb-6">
        <form onSubmit={handleApplyFilters} className="grid gap-4 md:grid-cols-4 md:items-end">
          <Select
            id="audit-module"
            label="Module"
            value={filters.module_name}
            options={MODULE_OPTIONS}
            onChange={(e) => setFilters((prev) => ({ ...prev, module_name: e.target.value }))}
          />
          <Input
            id="audit-entity"
            label="Entity type"
            placeholder="e.g. core_users"
            value={filters.entity_type}
            onChange={(e) => setFilters((prev) => ({ ...prev, entity_type: e.target.value }))}
          />
          <Input
            id="audit-action"
            label="Action contains"
            placeholder="e.g. LOGIN, UPDATE"
            value={filters.action}
            onChange={(e) => setFilters((prev) => ({ ...prev, action: e.target.value }))}
          />
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" className="flex-1">
              <Filter size={14} />
              Filter
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <Loader label="Loading audit logs" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !rows.length ? (
        <EmptyState
          icon={ScrollText}
          title="No audit events match"
          description="Try widening your filters or perform an audited action to see entries here."
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows.map((r) => ({ ...r, id: r.audit_log_id }))}
          />
          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal
        open={Boolean(selected)}
        title={selected ? `${selected.action} — ${selected.entity_type}` : 'Audit Entry'}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="flex flex-col gap-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-sm border border-edge-subtle bg-surface-1 p-3">
              <div>
                <p className="font-mono text-faint">TIMESTAMP</p>
                <p className="mt-0.5 text-ink">{formatDate(selected.created_at)}</p>
              </div>
              <div>
                <p className="font-mono text-faint">IP ADDRESS</p>
                <p className="mt-0.5 text-ink">{selected.ip_address || '—'}</p>
              </div>
              <div className="col-span-2">
                <p className="font-mono text-faint">USER AGENT</p>
                <p className="mt-0.5 break-all text-muted">{selected.user_agent || '—'}</p>
              </div>
            </div>

            {selected.old_values && (
              <div>
                <p className="mb-1.5 font-mono uppercase tracking-[0.1em] text-subtle">Previous Values</p>
                <pre className="max-h-48 overflow-auto rounded-sm border border-edge-subtle bg-canvas p-3 font-mono text-[11px] text-muted">
                  {JSON.stringify(selected.old_values, null, 2)}
                </pre>
              </div>
            )}

            {selected.new_values && (
              <div>
                <p className="mb-1.5 font-mono uppercase tracking-[0.1em] text-subtle">New Values</p>
                <pre className="max-h-48 overflow-auto rounded-sm border border-edge-subtle bg-canvas p-3 font-mono text-[11px] text-brand-300">
                  {JSON.stringify(selected.new_values, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}

function AuditLogs() {
  return (
    <PermissionGate permission="audit.read" showDeniedState>
      <AuditLogsContent />
    </PermissionGate>
  )
}

export default AuditLogs
