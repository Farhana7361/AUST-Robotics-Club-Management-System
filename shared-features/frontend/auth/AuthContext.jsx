import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import authApi from '../services/authApi.js'
import apiClient, { setUnauthorizedHandler } from '../services/apiClient.js'

const AuthContext = createContext(null)

function normalizeUser(raw) {
  if (!raw) return null
  const fullName = raw.full_name || raw.fullName || raw.email?.split('@')[0] || ''
  return {
    ...raw,
    full_name: fullName,
    fullName,
    admin: Boolean(raw.admin),
    roles: Array.isArray(raw.roles) ? raw.roles : [],
    permissions: Array.isArray(raw.permissions) ? raw.permissions : [],
  }
}

function unwrapUser(payload) {
  if (!payload || typeof payload !== 'object') return null
  return normalizeUser(payload.data?.user ?? payload.user ?? payload)
}

/**
 * Real backend-backed authentication provider.
 * Supports the shared-core JWT cookie (/auth/*) as well as the legacy club
 * session cookie (/login, /signup, /logout, /me). Both resolve to the same
 * merged user shape with roles, permissions, fullName/full_name, and admin.
 */
export function AuthProvider({ children }) {
  const [user, setUserState] = useState(null)
  const [initializing, setInitializing] = useState(true)

  const refreshUser = useCallback(async () => {
    try {
      const res = await authApi.me()
      const nextUser = unwrapUser(res)
      setUserState(nextUser)
      return nextUser
    } catch {
      setUserState(null)
      return null
    }
  }, [])

  useEffect(() => {
    let active = true
    authApi
      .me()
      .then((res) => {
        if (active) setUserState(unwrapUser(res))
      })
      .catch(() => {
        if (active) setUserState(null)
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
      setUserState(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  const setUser = useCallback((next) => {
    setUserState((previous) =>
      typeof next === 'function' ? normalizeUser(next(previous)) : normalizeUser(next),
    )
  }, [])

  const login = useCallback(async ({ signup = false, code, ...credentials } = {}) => {
    if (signup) {
      const payload = { ...credentials }
      if (code) payload.code = code
      const result = await apiClient.post('/signup', payload, { skipAuthRedirect: true })
      if (result?.verification) return result
      const nextUser = unwrapUser(result)
      setUserState(nextUser)
      return nextUser
    }

    const result = await apiClient.post('/login', credentials, { skipAuthRedirect: true })
    const nextUser = unwrapUser(result)
    setUserState(nextUser)
    return nextUser
  }, [])

  const register = useCallback(async ({ email, password, full_name, fullName, phone }) => {
    const res = await authApi.register({
      email,
      password,
      full_name: full_name || fullName,
      phone,
    })
    const nextUser = unwrapUser(res)
    setUserState(nextUser)
    return nextUser
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // Clear client state even if network fails
    } finally {
      setUserState(null)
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
    [user, initializing, login, register, logout, refreshUser, setUser],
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
