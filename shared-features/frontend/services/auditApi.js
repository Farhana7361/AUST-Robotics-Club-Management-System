import apiClient from './apiClient.js'

const auditApi = {
  list: (params) => apiClient.get(`/audit-logs${apiClient.buildQueryString(params)}`),
}

export default auditApi
