import apiClient from './apiClient.js'

const authApi = {
  register: (payload) => apiClient.post('/auth/register', payload, { skipAuthRedirect: true }),
  login: (payload) => apiClient.post('/auth/login', payload, { skipAuthRedirect: true }),
  logout: () => apiClient.post('/auth/logout', {}, { skipAuthRedirect: true }),
  me: () => apiClient.get('/auth/me', { skipAuthRedirect: true }),
  updateProfile: (payload) => apiClient.patch('/auth/profile', payload),
  changePassword: (payload) => apiClient.patch('/auth/password', payload),
}

export default authApi
