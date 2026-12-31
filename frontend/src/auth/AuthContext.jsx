import { createContext, useContext, useEffect, useState } from 'react'
import api, { tokenStore } from '../api'

const AuthContext = createContext(null)

export const homeFor = (role) => ({ patient: '/patient', caregiver: '/caregiver', admin: '/admin' })[role] || '/login'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(!!tokenStore.get())

  // Restore the session from a saved token when the page loads.
  useEffect(() => {
    if (!tokenStore.get()) return
    api
      .get('/auth/me')
      .then((r) => setUser(r.data))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password })
    tokenStore.set(data.access_token)
    setUser(data.user)
    return data.user
  }

  const logout = () => {
    tokenStore.clear()
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
