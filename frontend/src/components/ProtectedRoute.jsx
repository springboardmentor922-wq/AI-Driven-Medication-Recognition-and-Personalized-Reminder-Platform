import {
  Navigate,
  Outlet,
} from 'react-router-dom'

import useAuth from '../hooks/useAuth'

import {
  getRoleDashboard,
} from '../utils/roleRoutes'


export default function ProtectedRoute({
  allowedRoles,
}) {
  const { user, loading } = useAuth()


  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        Loading PillSync...
      </div>
    )
  }


  if (!user) {
    return <Navigate to="/login" replace />
  }


  if (
    allowedRoles &&
    !allowedRoles.includes(user.role)
  ) {
    return (
      <Navigate
        to={getRoleDashboard(user.role)}
        replace
      />
    )
  }


  return <Outlet />
}