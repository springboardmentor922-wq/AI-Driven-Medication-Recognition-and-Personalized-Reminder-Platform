import {
  useState,
  useEffect,
} from 'react'

import { AuthContext } from './authStore.js'

import {
  loginUser,
  registerUser,
  getCurrentUser,
} from '../api/auth'




export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)


  // Restore login session when the website reloads
  useEffect(() => {
    let cancelled = false

    async function initializeAuth() {
      const token = sessionStorage.getItem('access_token')

      if (!token) {
        if (!cancelled) {
          setLoading(false)
        }

        return
      }

      try {
        const currentUser = await getCurrentUser()

        if (
          !cancelled &&
          sessionStorage.getItem('access_token') === token
        ) {
          setUser(currentUser)
        }

      } catch (error) {

  if (!cancelled) {

    const status = error.response?.status

    if (status === 401 || status === 403) {

      if (
        sessionStorage.getItem('access_token') === token
      ) {
        sessionStorage.removeItem('access_token')
      }

    }

    setUser(null)
  }

  console.error('Session initialization failed')
} finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }


    function handleUnauthorized() {
      setUser(null)
      setLoading(false)
    }


    window.addEventListener(
      'auth:unauthorized',
      handleUnauthorized
    )

    initializeAuth()

    return () => {
      cancelled = true

      window.removeEventListener(
        'auth:unauthorized',
        handleUnauthorized
      )
    }

  }, [])


  // Login function
  async function login(email, password) {
    const data = await loginUser(email, password)

    sessionStorage.setItem(
      'access_token',
      data.access_token
    )

    try {
      const currentUser = await getCurrentUser()

      setUser(currentUser)

      return currentUser

    } catch (error) {
      sessionStorage.removeItem('access_token')
      setUser(null)

      throw error
    }
  }


  // Registration function
  async function register(userData) {
    return await registerUser(userData)
  }

async function refreshUser() {
  const token = sessionStorage.getItem('access_token')

  if (!token) return null

  const currentUser = await getCurrentUser()

  if (sessionStorage.getItem('access_token') === token) {
    setUser(currentUser)
  }

  return currentUser
}

  // Logout function
  function logout() {
    sessionStorage.removeItem('access_token')
    setUser(null)
  }


  const value = {
    user,
    loading,
    login,
    register,
    logout,
    refreshUser,
    isAuthenticated: Boolean(user),
  }


  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}