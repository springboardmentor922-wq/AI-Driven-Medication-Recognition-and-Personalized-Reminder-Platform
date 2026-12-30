import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  getCurrentAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
} from '../api/client.js'
import { AuthContext } from './authContext.js'

const TOKEN_KEY = 'pillsync_access_token'

function readStoredToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY)
}

function saveToken(token, rememberMe) {
  sessionStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(TOKEN_KEY)
  const storage = rememberMe ? localStorage : sessionStorage
  storage.setItem(TOKEN_KEY, token)
}

function clearStoredToken() {
  sessionStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

// If the user was redirected back from a Google OAuth flow, the token was
// temporarily copied to localStorage (because sessionStorage is wiped during
// cross-origin navigation). Move it back to sessionStorage now and remove the
// localStorage copy so the user's original session-only preference is kept.
function recoverOAuthRedirectToken() {
  const oauthFlag = localStorage.getItem('pillsync_oauth_redirect_in_progress')
  if (!oauthFlag) return
  localStorage.removeItem('pillsync_oauth_redirect_in_progress')
  const lsToken = localStorage.getItem(TOKEN_KEY)
  if (lsToken && !sessionStorage.getItem(TOKEN_KEY)) {
    sessionStorage.setItem(TOKEN_KEY, lsToken)
    localStorage.removeItem(TOKEN_KEY)
  }
}

recoverOAuthRedirectToken()

function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(() => readStoredToken())
  const [isLoading, setIsLoading] = useState(() => Boolean(readStoredToken()))

  useEffect(() => {
    let active = true
    const token = readStoredToken()

    if (!token) {
      return () => {
        active = false
      }
    }

    getCurrentAccount(token)
      .then((account) => {
        if (active) setUser(account)
      })
      .catch((error) => {
        if (error.status === 401 || error.status === 403) {
          clearStoredToken()
          if (active) setToken(null)
        }
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function login(credentials, rememberMe) {
    const tokenResponse = await loginAccount(credentials)
    const account = await getCurrentAccount(tokenResponse.access_token)
    saveToken(tokenResponse.access_token, rememberMe)
    setToken(tokenResponse.access_token)
    setUser(account)
    return account
  }

  async function register(details) {
    return registerAccount(details)
  }

  const refreshCurrentUser = useCallback(async () => {
    if (!token) return null
    const account = await getCurrentAccount(token)
    setUser(account)
    return account
  }, [token])

  const logout = useCallback(async () => {
    try {
      if (token) await logoutAccount(token)
    } finally {
      clearStoredToken()
      setToken(null)
      setUser(null)
    }
  }, [token])

  const value = useMemo(
    () => ({ user, token, isLoading, login, register, refreshCurrentUser, logout }),
    [user, token, isLoading, refreshCurrentUser, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export { AuthProvider }
