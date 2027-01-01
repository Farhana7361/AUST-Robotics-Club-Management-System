import { useCallback, useEffect, useState } from 'react'
import { Plus, Shield, UserCheck } from 'lucide-react'
import rbacApi from '../services/rbacApi.js'
import userApi from '../services/userApi.js'
import { useToast } from '../components/Toast.jsx'
import PageHeader from '../components/PageHeader.jsx'
import PermissionGate from '../components/PermissionGate.jsx'
import Card from '../components/Card.jsx'
import Tabs from '../components/Tabs.jsx'
import Button from '../components/Button.jsx'
import Badge from '../components/Badge.jsx'
import Input from '../components/Input.jsx'
import Select from '../components/Select.jsx'
import DataTable from '../components/DataTable.jsx'
import Loader from '../components/Loader.jsx'
import ErrorState from '../components/ErrorState.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Modal from '../components/Modal.jsx'

function RbacManagementContent() {
  const toast = useToast()
  const [activeTab, setActiveTab] = useState('roles')
  const [roles, setRoles] = useState([])
  const [permissions, setPermissions] = useState([])
  const [assignments, setAssignments] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [roleModalOpen, setRoleModalOpen] = useState(false)
  const [roleForm, setRoleForm] = useState({ role_key: '', role_name: '', module_scope: 'GLOBAL', description: '' })
  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [assignForm, setAssignForm] = useState({ user_id: '', role_id: '', scope_module: '' })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [rolesRes, assignRes, usersRes] = await Promise.all([
        rbacApi.listRoles(),
        rbacApi.listAssignments(),
        userApi.list({ limit: 100 }),
      ])
      setRoles(rolesRes?.data?.roles || [])
      setPermissions(rolesRes?.data?.permissions || [])
      setAssignments(assignRes?.data || [])
      setUsers(usersRes?.data || [])
    } catch (err) {
      setError(err?.message || 'Failed to load RBAC configuration.')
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

  async function handleCreateRole(event) {
    event.preventDefault()
    try {
      await rbacApi.createRole(roleForm)
      toast.success('Role created.')
      setRoleModalOpen(false)
      setRoleForm({ role_key: '', role_name: '', module_scope: 'GLOBAL', description: '' })
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to create role.')
    }
  }

  async function handleAssignRole(event) {
    event.preventDefault()
    try {
      await rbacApi.assignRole({
        user_id: Number(assignForm.user_id),
        role_id: Number(assignForm.role_id),
        scope_module: assignForm.scope_module || null,
      })
      toast.success('Role assigned to user.')
      setAssignModalOpen(false)
      setAssignForm({ user_id: '', role_id: '', scope_module: '' })
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to assign role.')
    }
  }

  async function handleRevokeAssignment(row) {
    const nextStatus = row.status === 'ACTIVE' ? 'REVOKED' : 'ACTIVE'
    try {
      await rbacApi.updateAssignmentStatus(row.user_role_id, nextStatus)
      toast.success(`Assignment updated to ${nextStatus}.`)
      load()
    } catch (err) {
      toast.error(err?.message || 'Failed to update assignment.')
    }
  }

  const roleColumns = [
    {
      key: 'role_key',
      header: 'Key',
      render: (r) => <span className="font-mono text-xs text-ink">{r.role_key}</span>,
    },
    { key: 'role_name', header: 'Name' },
    {
      key: 'module_scope',
      header: 'Scope',
      render: (r) => <Badge variant="info">{r.module_scope}</Badge>,
    },
    { key: 'permission_count', header: 'Permissions' },
    { key: 'user_count', header: 'Active Users' },
  ]

  const assignmentColumns = [
    {
      key: 'user',
      header: 'User',
      render: (a) => (
        <div>
          <p className="text-sm text-ink">{a.user_name || a.user_email}</p>
          <p className="font-mono text-xs text-subtle">{a.user_email}</p>
        </div>
      ),
    },
    {
      key: 'role_key',
      header: 'Role',
      render: (a) => <Badge variant="success">{a.role_key}</Badge>,
    },
    {
      key: 'scope',
      header: 'Scope',
      render: (a) => <span className="font-mono text-xs text-muted">{a.scope_module || 'GLOBAL'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (a) => <Badge variant={a.status === 'ACTIVE' ? 'success' : 'neutral'}>{a.status}</Badge>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (a) => (
        <Button variant="ghost" size="sm" onClick={() => handleRevokeAssignment(a)}>
          {a.status === 'ACTIVE' ? 'Revoke' : 'Restore'}
        </Button>
      ),
    },
  ]

  return (
    <div className="mx-auto max-w-page">
      <PageHeader
        eyebrow="Shared / Core"
        title="Roles & Permissions"
        description="Manage global RBAC roles, permission catalog, and user role assignments."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setAssignModalOpen(true)}>
              <UserCheck size={15} />
              Assign role
            </Button>
            <Button size="sm" onClick={() => setRoleModalOpen(true)}>
              <Plus size={15} />
              New role
            </Button>
          </>
        }
      />

      <Tabs
        className="mb-6"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'roles', label: 'Roles', count: roles.length, icon: Shield },
          { id: 'assignments', label: 'Assignments', count: assignments.length, icon: UserCheck },
          { id: 'permissions', label: 'Permissions', count: permissions.length },
        ]}
      />

      {loading ? (
        <Loader label="Loading RBAC configuration" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : activeTab === 'roles' ? (
        roles.length ? (
          <DataTable columns={roleColumns} rows={roles.map((r) => ({ ...r, id: r.role_id }))} />
        ) : (
          <EmptyState title="No roles defined" description="Run the RBAC seed script or create a role." />
        )
      ) : activeTab === 'assignments' ? (
        assignments.length ? (
          <DataTable
            columns={assignmentColumns}
            rows={assignments.map((a) => ({ ...a, id: a.user_role_id }))}
          />
        ) : (
          <EmptyState title="No role assignments yet" description="Assign a role to a user to grant module access." />
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {permissions.map((perm) => (
            <Card key={perm.permission_id} padding="p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-mono text-xs text-brand-400">{perm.permission_key}</p>
                <Badge variant="neutral">{perm.module_scope}</Badge>
              </div>
              <p className="mt-1.5 text-sm font-medium text-ink">{perm.permission_name}</p>
              {perm.description && <p className="mt-1 text-xs text-subtle">{perm.description}</p>}
            </Card>
          ))}
        </div>
      )}

      <Modal open={roleModalOpen} title="Create role" onClose={() => setRoleModalOpen(false)}>
        <form onSubmit={handleCreateRole} className="flex flex-col gap-4">
          <Input
            id="role-key"
            label="Role key"
            required
            placeholder="e.g. WORKSHOP_LEAD"
            value={roleForm.role_key}
            onChange={(e) => setRoleForm((p) => ({ ...p, role_key: e.target.value }))}
          />
          <Input
            id="role-name"
            label="Role name"
            required
            value={roleForm.role_name}
            onChange={(e) => setRoleForm((p) => ({ ...p, role_name: e.target.value }))}
          />
          <Select
            id="role-scope"
            label="Module scope"
            value={roleForm.module_scope}
            options={[
              { value: 'GLOBAL', label: 'Global' },
              { value: 'SHARED', label: 'Shared' },
              { value: 'EVENT', label: 'Event Management' },
              { value: 'ADMINISTRATION', label: 'Administration' },
            ]}
            onChange={(e) => setRoleForm((p) => ({ ...p, module_scope: e.target.value }))}
          />
          <Input
            id="role-desc"
            label="Description"
            value={roleForm.description}
            onChange={(e) => setRoleForm((p) => ({ ...p, description: e.target.value }))}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create role</Button>
          </div>
        </form>
      </Modal>

      <Modal open={assignModalOpen} title="Assign role to user" onClose={() => setAssignModalOpen(false)}>
        <form onSubmit={handleAssignRole} className="flex flex-col gap-4">
          <Select
            id="assign-user"
            label="User"
            required
            placeholder="Select a user"
            value={assignForm.user_id}
            options={users.map((u) => ({ value: String(u.user_id), label: `${u.full_name || u.email} (${u.email})` }))}
            onChange={(e) => setAssignForm((p) => ({ ...p, user_id: e.target.value }))}
          />
          <Select
            id="assign-role"
            label="Role"
            required
            placeholder="Select a role"
            value={assignForm.role_id}
            options={roles.map((r) => ({ value: String(r.role_id), label: `${r.role_name} (${r.role_key})` }))}
            onChange={(e) => setAssignForm((p) => ({ ...p, role_id: e.target.value }))}
          />
          <Select
            id="assign-scope"
            label="Scope (optional)"
            value={assignForm.scope_module}
            options={[
              { value: '', label: 'Global (no module restriction)' },
              { value: 'EVENT', label: 'Event Management' },
              { value: 'ADMINISTRATION', label: 'Administration' },
            ]}
            onChange={(e) => setAssignForm((p) => ({ ...p, scope_module: e.target.value }))}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Assign role</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function RbacManagement() {
  return (
    <PermissionGate permission="rbac.manage" showDeniedState>
      <RbacManagementContent />
    </PermissionGate>
  )
}

export default RbacManagement
