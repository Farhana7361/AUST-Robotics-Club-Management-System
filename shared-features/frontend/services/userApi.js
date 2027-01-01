import apiClient from './apiClient.js'

const userApi = {
  list: (params) => apiClient.get(`/users${apiClient.buildQueryString(params)}`),
  getById: (id) => apiClient.get(`/users/${id}`),
  create: (payload) => apiClient.post('/users', payload),
  updateStatus: (id, status) => apiClient.patch(`/users/${id}/status`, { status }),
}

export default userApi
