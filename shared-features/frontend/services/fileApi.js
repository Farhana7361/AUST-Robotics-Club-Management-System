import apiClient from './apiClient.js'

const fileApi = {
  list: (params) => apiClient.get(`/files${apiClient.buildQueryString(params)}`),
  getById: (id) => apiClient.get(`/files/${id}`),
  upload: (file, { folder = 'uploads', category } = {}) => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('folder', folder)
    if (category) formData.append('category', category)
    return apiClient.upload('/files/upload', formData)
  },
  downloadUrl: (id) => `${apiClient.baseUrl}/files/${id}/download`,
  download: (id) => apiClient.download(`/files/${id}/download`),
  remove: (id) => apiClient.delete(`/files/${id}`),
}

export default fileApi
