import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import authApi from '../services/authApi.js'
import { setUnauthorizedHandler } from '../services/apiClient.js'

const AuthContext = createContext(null)

/**
 * Real backend-backed authentication provider.
 * Uses HTTP-only session cookie verified against core_users, core_user_roles,
 * core_roles, core_role_permissions, and core_permissions.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [initializing, setInitializing] = useState(true)

  const refreshUser = useCallback(async () => {
    try {
      const res = await authApi.me()
      const nextUser = res?.data?.user ?? null
      setUser(nextUser)
      return nextUser
    } catch {
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    let active = true
    authApi
      .me()
      .then((res) => {
        if (active) setUser(res?.data?.user ?? null)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setInitializing(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  const login = useCallback(async ({ email, password }) => {
    const res = await authApi.login({ email, password })
    const nextUser = res?.data?.user ?? null
    setUser(nextUser)
    return nextUser
  }, [])

  const register = useCallback(async ({ email, password, full_name, phone }) => {
    const res = await authApi.register({ email, password, full_name, phone })
    const nextUser = res?.data?.user ?? null
    setUser(nextUser)
    return nextUser
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // Clear client state even if network fails
    } finally {
      setUser(null)
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      initializing,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshUser,
      setUser,
    }),
    [user, initializing, login, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export default AuthContext
