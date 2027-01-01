import apiClient from './apiClient.js'

const documentApi = {
  listTemplates: (params) => apiClient.get(`/documents/templates${apiClient.buildQueryString(params)}`),
  createTemplate: (payload) => apiClient.post('/documents/templates', payload),
  listGenerated: (params) => apiClient.get(`/documents/generated${apiClient.buildQueryString(params)}`),
  generate: (payload) => apiClient.post('/documents/generate', payload),
  downloadUrl: (id) => `${apiClient.baseUrl}/documents/generated/${id}/download`,
  download: (id) => apiClient.download(`/documents/generated/${id}/download`),
}

export default documentApi
