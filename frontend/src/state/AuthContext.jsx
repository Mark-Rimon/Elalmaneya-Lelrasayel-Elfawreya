import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api'

/*
 * AuthContext: who is logged in?
 *   user === undefined -> still checking the cookie (show a splash screen)
 *   user === null      -> logged out
 *   user === {...}     -> logged in
 */
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined)

  // On first load, ask the server if the "remember_me" cookie is still valid.
  useEffect(() => {
    let alive = true
    api.me().then((u) => alive && setUser(u)).catch(() => alive && setUser(null))
    return () => { alive = false }
  }, [])

  const login = useCallback(async (username, password) => setUser(await api.login(username, password)), [])
  const register = useCallback(async (form) => setUser(await api.register(form)), [])
  const logout = useCallback(async (all = false) => {
    try { await api.logout(all) } finally { setUser(null) }
  }, [])

  const value = useMemo(() => ({ user, setUser, login, register, logout }), [user, login, register, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
