import { Navigate } from 'react-router-dom'
import { homeFor, useAuth } from './AuthContext'

// Only lets a logged-in user with one of `roles` through; others are redirected.
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth()
  if (loading) return <p className="p-10 text-muted">Loading…</p>
  if (!user) return <Navigate to="/login" replace />
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />
  return children
}
