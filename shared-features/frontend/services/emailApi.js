import apiClient from './apiClient.js'

const emailApi = {
  listTemplates: (params) => apiClient.get(`/email/templates${apiClient.buildQueryString(params)}`),
  createTemplate: (payload) => apiClient.post('/email/templates', payload),
  listMessages: (params) => apiClient.get(`/email/messages${apiClient.buildQueryString(params)}`),
  getMessage: (id) => apiClient.get(`/email/messages/${id}`),
  sendMessage: (payload) => apiClient.post('/email/messages', payload),
  retryMessage: (id) => apiClient.post(`/email/messages/${id}/retry`, {}),
}

export default emailApi
