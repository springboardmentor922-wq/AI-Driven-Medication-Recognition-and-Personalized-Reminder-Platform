import { Navigate, useLocation } from 'react-router-dom'
import { getDashboardPath } from './dashboardRoutes.js'
import { useAuth } from './useAuth.js'

function RequireAuth({ role, children }) {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <main className="auth-loading" aria-live="polite">
        Checking your session…
      </main>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (role && user.role !== role) {
    return <Navigate to={getDashboardPath(user.role)} replace />
  }

  return children
}

export default RequireAuth
