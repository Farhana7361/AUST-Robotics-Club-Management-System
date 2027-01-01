import { createContext, useContext, useEffect, useState } from 'react'
import api from '../services/apiClient.js'
const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, set] = useState(null),
    [initializing, init] = useState(true)
  useEffect(() => {
    let active = true
    api
      .get('/me')
      .catch(() => null)
      .then((u) => {
        if (active) {
          set(u)
          init(false)
        }
      })
    return () => {
      active = false
    }
  }, [])
  async function login({ signup, ...body }) {
    const u = await api.post(signup ? '/signup' : '/login', body)
    if (!u.verification) set(u)
    return u
  }
  async function logout() {
    await api.post('/logout', {})
    set(null)
  }
  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        isAuthenticated: !!user,
        login,
        logout,
        updateName: (fullName) => set((current) => (current ? { ...current, fullName } : current)),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext)
}
export default AuthContext
