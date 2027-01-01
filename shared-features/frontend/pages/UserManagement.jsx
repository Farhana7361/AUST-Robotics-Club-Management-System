import { useCallback, useEffect, useState } from 'react'
import { Plus, RefreshCw, Search, Users } from 'lucide-react'
import userApi from '../services/userApi.js'
import usePagination from '../hooks/usePagination.js'
import { useToast } from '../components/Toast.jsx'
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

function statusVariant(status) {
  if (status === 'ACTIVE') return 'success'
  if (status === 'SUSPENDED') return 'danger'
  return 'neutral'
}

function UserManagementContent() {
  const toast = useToast()
  const { page, limit, setPage, reset } = usePagination(1, 20)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', password: '', phone: '' })
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await userApi.list({ search, status: statusFilter, page, limit })
      setRows(res?.data || [])
      setMeta(res?.pagination || { page, totalPages: 1, total: 0 })
    } catch (err) {
      setError(err?.message || 'Failed to load users.')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, page, limit])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function handleCreate(event) {
    event.preventDefault()
    setFormError('')
    setCreating(true)
    try {
      await userApi.create(form)
      toast.success('User account created.')
      setCreateOpen(false)
      setForm({ full_name: '', email: '', password: '', phone: '' })
      load()
    } catch (err) {
      setFormError(err?.message || 'Failed to create user.')
    } finally {
      setCreating(false)
    }
  }

  async function handleToggleStatus(row) {
    const nextStatus = row.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
    try {
      await userApi.updateStatus(row.user_id, nextStatus)
      toast.success(`User status updated to ${nextStatus}.`)
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to update user status.')
    }
  }

  const columns = [
    {
      key: 'user',
      header: 'User',
      render: (row) => (
        <div>
          <p className="font-medium text-ink">{row.full_name || '—'}</p>
          <p className="font-mono text-xs text-subtle">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'roles',
      header: 'Roles',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.roles?.length ? (
            row.roles.map((r) => <Badge key={r} variant="info">{r}</Badge>)
          ) : (
            <span className="text-xs text-faint">None</span>
          )}
        </div>
      ),
    },
    {
      key: 'member_code',
      header: 'Club Member',
      render: (row) => (
        <span className="font-mono text-xs text-muted">{row.member_code || '—'}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <Badge variant={statusVariant(row.status)}>{row.status}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <PermissionGate permission="users.manage">
          <Button variant="ghost" size="sm" onClick={() => handleToggleStatus(row)}>
            {row.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
          </Button>
        </PermissionGate>
      ),
    },
  ]

  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        eyebrow="Shared / Core"
        title="System Users"
        description="Manage software accounts (core_users), status, and linked club member identities."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={load} loading={loading}>
              <RefreshCw size={15} />
              Refresh
            </Button>
            <PermissionGate permission="users.manage">
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus size={15} />
                New user
              </Button>
            </PermissionGate>
          </>
        }
      />

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_200px] sm:items-end">
          <Input
            id="user-search"
            label="Search users"
            placeholder="Name or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              reset()
            }}
          />
          <Select
            id="user-status"
            label="Status"
            value={statusFilter}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'ACTIVE', label: 'Active' },
              { value: 'INACTIVE', label: 'Inactive' },
              { value: 'SUSPENDED', label: 'Suspended' },
            ]}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              reset()
            }}
          />
        </div>
      </Card>

      {loading ? (
        <Loader label="Loading users" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !rows.length ? (
        <EmptyState
          icon={Users}
          title="No users found"
          description="Try adjusting your search or create a new system account."
        />
      ) : (
        <>
          <DataTable columns={columns} rows={rows.map((r) => ({ ...r, id: r.user_id }))} />
          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal open={createOpen} title="Create system user" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="text-xs text-danger">
              {formError}
            </p>
          )}
          <Input
            id="new-user-name"
            label="Full name"
            required
            value={form.full_name}
            onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
          />
          <Input
            id="new-user-email"
            label="Email"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
          />
          <Input
            id="new-user-password"
            label="Temporary password"
            type="password"
            required
            description="Minimum 8 characters."
            value={form.password}
            onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
          />
          <Input
            id="new-user-phone"
            label="Phone (optional)"
            value={form.phone}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              <Search size={0} className="hidden" />
              Create user
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function UserManagement() {
  return (
    <PermissionGate permission="users.read" showDeniedState>
      <UserManagementContent />
    </PermissionGate>
  )
}

export default UserManagement
