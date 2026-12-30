import { useContext } from 'react'
import { AuthContext } from './authContext.js'

function useAuth() {
  const context = useContext(AuthContext)
  if (context === null) {
    throw new Error('useAuth must be used inside an AuthProvider.')
  }
  return context
}

export { useAuth }
