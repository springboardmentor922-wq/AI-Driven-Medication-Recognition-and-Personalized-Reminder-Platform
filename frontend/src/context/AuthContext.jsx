import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'

import api from '../services/api'
import { registerFirebaseDevice } from '../services/firebase'

const AuthContext = createContext(null)
const DEVICE_TOKEN_STORAGE_KEY = 'pillsync_fcm_token'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notificationStatus, setNotificationStatus] = useState('idle')

  const saveSession = useCallback((data) => {
    sessionStorage.setItem('pillsync_token', data.access_token)
    setUser(data.user)
  }, [])

  const login = useCallback(async (email, password, expectedRole = null) => {
    const response = await api.post('/api/auth/login', {
      email,
      password,
    })

    const authenticatedUser = response.data.user

    if (expectedRole && authenticatedUser.role !== expectedRole) {
      const roleError = new Error(
        `This account is registered as ${authenticatedUser.role}. Please use the ${authenticatedUser.role} portal.`
      )
      roleError.code = 'PILLSYNC_ROLE_MISMATCH'
      throw roleError
    }

    saveSession(response.data)
    return authenticatedUser
  }, [saveSession])

  const register = useCallback(async (formData, expectedRole = null) => {
    const response = await api.post('/api/auth/register', formData)
    const authenticatedUser = response.data.user

    if (expectedRole && authenticatedUser.role !== expectedRole) {
      const roleError = new Error(
        `This account is registered as ${authenticatedUser.role}. Please use the ${authenticatedUser.role} portal.`
      )
      roleError.code = 'PILLSYNC_ROLE_MISMATCH'
      throw roleError
    }

    saveSession(response.data)
    return authenticatedUser
  }, [saveSession])

  const loginWithGoogle = useCallback(async (credential, role = 'patient') => {
    const response = await api.post('/api/auth/google', {
      credential,
      role,
    })

    saveSession(response.data)
    return response.data.user
  }, [saveSession])

  const enableNotifications = useCallback(async () => {
    if (!sessionStorage.getItem('pillsync_token')) {
      throw new Error('Please sign in before enabling notifications.')
    }

    setNotificationStatus('registering')

    try {
      const deviceToken = await registerFirebaseDevice()

      await api.post('/api/devices/register', {
        token: deviceToken,
        platform: 'web',
      })

      localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, deviceToken)
      setNotificationStatus('enabled')

      return true
    } catch (error) {
      setNotificationStatus('error')
      throw error
    }
  }, [])

  const logout = useCallback(async () => {
    const deviceToken = localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY)

    if (deviceToken && sessionStorage.getItem('pillsync_token')) {
      try {
        await api.post('/api/devices/unregister', {
          token: deviceToken,
          platform: 'web',
        })
      } catch (error) {
        console.error('Could not deactivate the device token:', error)
      }
    }

    localStorage.removeItem(DEVICE_TOKEN_STORAGE_KEY)
    sessionStorage.removeItem('pillsync_token')
    setUser(null)
    setNotificationStatus('idle')
  }, [])

  useEffect(() => {
    let active = true

    async function restoreSession() {
      const token = sessionStorage.getItem('pillsync_token')

      if (!token) {
        setLoading(false)
        return
      }

      try {
        const response = await api.get('/api/auth/me')

        if (active) {
          setUser(response.data)
        }
      } catch {
        sessionStorage.removeItem('pillsync_token')

        if (active) {
          setUser(null)
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    restoreSession()

    return () => {
      active = false
    }
  }, [])

  const value = {
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    register,
    loginWithGoogle,
    logout,
    enableNotifications,
    notificationStatus,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

/* eslint-disable-next-line react-refresh/only-export-components */
export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return context
}
