import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { getMe, login as authLogin, logout as authLogout } from '../api/auth.js'

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getMe()
      .then((userData) => {
        setUser(userData)
      })
      .catch(() => {
        setUser(null)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null)
    }
    window.addEventListener('tt:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('tt:unauthorized', handleUnauthorized)
  }, [])

  const login = useCallback(async (username, password) => {
    const session = await authLogin(username, password)
    setUser(session.user)
    return session
  }, [])

  const logout = useCallback(async () => {
    await authLogout()
    setUser(null)
  }, [])

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser)
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      updateUser,
      isAuthenticated: Boolean(user),
      isCR: user?.role === 'CR',
      isAdmin: user?.role === 'ADMIN',
    }),
    [user, loading, login, logout, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
