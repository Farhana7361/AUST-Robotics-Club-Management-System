import apiClient from './apiClient.js'

const memberApi = {
  list: (params) => apiClient.get(`/members${apiClient.buildQueryString(params)}`),
  getById: (id) => apiClient.get(`/members/${id}`),
  create: (payload) => apiClient.post('/members', payload),
  update: (id, payload) => apiClient.patch(`/members/${id}`, payload),
}

export default memberApi
