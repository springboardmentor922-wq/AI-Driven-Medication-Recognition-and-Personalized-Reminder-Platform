import { Navigate, useNavigate } from 'react-router-dom'

import {
  Pill,
  LogOut,
  CheckCircle2,
  HeartPulse,
  Users,
  ShieldCheck,
} from 'lucide-react'

import toast from 'react-hot-toast'

import useAuth from '../hooks/useAuth'

import {
  getRoleDashboard,
} from '../utils/roleRoutes'


const roleIcons = {
  patient: HeartPulse,
  caregiver: Users,
  admin: ShieldCheck,
}


export default function TemporaryDashboard({
  requiredRole,
}) {
  const { user, logout } = useAuth()

  const navigate = useNavigate()


  if (!user) {
    return <Navigate to="/login" replace />
  }


  if (user.role !== requiredRole) {
    return (
      <Navigate
        to={getRoleDashboard(user.role)}
        replace
      />
    )
  }


  const RoleIcon = roleIcons[user.role]


  function handleLogout() {
    logout()

    toast.success('Logged out successfully')

    navigate('/login', { replace: true })
  }


  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">

      <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">

        <div className="flex items-center gap-3 text-teal-700">

          <Pill size={32} />

          <h1 className="text-3xl font-bold">
            PillSync
          </h1>

        </div>


        <div className="mt-8 flex items-center gap-4">

          <div className="rounded-2xl bg-teal-50 p-4 text-teal-600">
            <RoleIcon size={32} />
          </div>

          <div>

            <h2 className="text-2xl font-bold capitalize">
              {user.role} Dashboard
            </h2>

            <p className="mt-1 text-slate-500">
              Welcome, {user.full_name}
            </p>

          </div>

        </div>


        <div className="mt-6 rounded-xl bg-green-50 p-4 text-green-700">

          <div className="flex items-center gap-2">

            <CheckCircle2 size={20} />

            <span className="font-semibold">
              Login and role-based navigation successful
            </span>

          </div>

        </div>


        <div className="mt-6 space-y-3 rounded-xl border border-slate-200 p-5 text-sm">

          <p>
            <strong>User ID:</strong> {user.id}
          </p>

          <p>
            <strong>Name:</strong> {user.full_name}
          </p>

          <p>
            <strong>Email:</strong> {user.email}
          </p>

          <p>
            <strong>Role:</strong> {user.role}
          </p>

          <p>
            <strong>Status:</strong>{' '}
            {user.is_active ? 'Active' : 'Inactive'}
          </p>

        </div>


        <button
          onClick={handleLogout}
          className="mt-6 flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 font-medium text-white hover:bg-red-700"
        >

          <LogOut size={18} />

          Logout

        </button>


        <p className="mt-6 text-center text-xs text-slate-400">
          Temporary dashboard — Phase 12.3
        </p>

      </div>

    </div>
  )
}