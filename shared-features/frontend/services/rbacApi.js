import apiClient from './apiClient.js'

const rbacApi = {
  listRoles: () => apiClient.get('/rbac/roles'),
  getRole: (id) => apiClient.get(`/rbac/roles/${id}`),
  createRole: (payload) => apiClient.post('/rbac/roles', payload),
  updateRole: (id, payload) => apiClient.patch(`/rbac/roles/${id}`, payload),
  setRolePermissions: (id, permission_ids) => apiClient.put(`/rbac/roles/${id}/permissions`, { permission_ids }),
  createPermission: (payload) => apiClient.post('/rbac/permissions', payload),
  listAssignments: (params) => apiClient.get(`/rbac/assignments${apiClient.buildQueryString(params)}`),
  assignRole: (payload) => apiClient.post('/rbac/assignments', payload),
  updateAssignmentStatus: (id, status) => apiClient.patch(`/rbac/assignments/${id}/status`, { status }),
}

export default rbacApi
