import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

function destinationFor(role) {
  if (role === 'admin') return '/admin'
  if (role === 'caregiver') return '/caregiver'
  return '/patient'
}

export default function ProtectedRoute({ allowedRoles }) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="auth-loading">
        <div className="auth-spinner" />
        <p>Preparing your PillSync workspace...</p>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={destinationFor(user.role)} replace />
  }

  return <Outlet />
}
