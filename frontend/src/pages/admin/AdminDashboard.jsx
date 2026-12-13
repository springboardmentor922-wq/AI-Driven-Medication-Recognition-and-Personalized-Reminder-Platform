import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'

import {
  Users,
  HeartPulse,
  ShieldCheck,
  UserRound,
  Link2,
  UserCog,
  ArrowUpRight,
} from 'lucide-react'

import useAuth from '../../hooks/useAuth'

import StatCard from '../../components/StatCard'
import LoadingSpinner from '../../components/LoadingSpinner'
import StatusBadge from '../../components/StatusBadge'

import {
  getUsers,
  getPatients,
  getCaregivers,
  getAssignments,
} from '../../api/admin'

import {
  getErrorMessage,
} from '../../utils/errorHandler'

import {
  navigationItems,
} from '../../utils/navigation'


export default function AdminDashboard() {
  const { user } = useAuth()

  const [users, setUsers] = useState([])
  const [patients, setPatients] = useState([])
  const [caregivers, setCaregivers] = useState([])
  const [assignments, setAssignments] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')


  useEffect(() => {
    let cancelled = false

    async function loadDashboard() {
      try {
        const [
          usersData,
          patientsData,
          caregiversData,
          assignmentsData,
        ] = await Promise.all([
          getUsers(),
          getPatients(),
          getCaregivers(),
          getAssignments(),
        ])

        if (!cancelled) {
          setUsers(usersData)
          setPatients(patientsData)
          setCaregivers(caregiversData)
          setAssignments(assignmentsData)
        }

      } catch (error) {
        if (!cancelled) {
          setError(getErrorMessage(error))
        }

      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadDashboard()

    return () => {
      cancelled = true
    }

  }, [])


  if (loading) {
    return (
      <LoadingSpinner
        message="Loading admin dashboard..."
      />
    )
  }


  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">

        {error}

        <button
          onClick={() => window.location.reload()}
          className="ml-3 font-semibold underline"
        >
          Retry
        </button>

      </div>
    )
  }


  const activeUsers = users.filter(
    (item) => item.is_active
  ).length

  const inactiveUsers = users.length - activeUsers

  const activePercentage = users.length
    ? Math.round((activeUsers / users.length) * 100)
    : 0

  const recentUsers = [...users]
    .sort((a, b) =>
      new Date(b.created_at) - new Date(a.created_at)
    )
    .slice(0, 5)

  const quickActions = navigationItems.admin.filter(
    (item) => item.label !== 'Dashboard'
  )

  const today = new Date().toLocaleDateString(
    'en-IN',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }
  )


  return (
    <div className="space-y-7">

      {/* Welcome heading */}

      <div className="flex flex-wrap items-end justify-between gap-4">

        <div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Welcome, {user.full_name}!
          </h1>

          <p className="mt-2 text-slate-500">
            Monitor and manage your healthcare platform.
          </p>

        </div>

        <p className="text-sm text-slate-500">
          {today}
        </p>

      </div>


      {/* Welcome banner */}

      <section className="relative overflow-hidden rounded-2xl bg-linear-to-r from-teal-800 to-teal-600 p-6 text-white shadow-sm sm:p-8">

        <div className="pointer-events-none absolute -right-12 -top-20 h-72 w-72 rounded-full bg-white/5" />

        <div className="relative flex items-center justify-between gap-6">

          <div>

            <p className="text-xs font-semibold uppercase tracking-widest text-teal-200">
              Admin Portal
            </p>

            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              Manage PillSync with confidence.
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-relaxed text-teal-100 sm:text-base">
              Manage user accounts, patient profiles,
              caregivers and patient assignments
              from a single workspace.
            </p>

          </div>

          <div className="hidden rounded-full bg-white/10 p-7 sm:block">

            <ShieldCheck
              size={65}
              strokeWidth={1.5}
            />

          </div>

        </div>

      </section>


      {/* Platform statistics */}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 2xl:grid-cols-4">

        <StatCard
          title="Total Users"
          value={users.length}
          description="All registered accounts"
          icon={Users}
          color="teal"
        />

        <StatCard
          title="Total Patients"
          value={patients.length}
          description="Registered patient profiles"
          icon={HeartPulse}
          color="blue"
        />

        <StatCard
          title="Total Caregivers"
          value={caregivers.length}
          description="Registered caregiver profiles"
          icon={UserRound}
          color="violet"
        />

        <StatCard
          title="Total Assignments"
          value={assignments.length}
          description="Existing caregiver assignments"
          icon={Link2}
          color="green"
        />

      </div>


      {/* Account overview */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex items-center gap-2">

          <UserCog
            size={23}
            className="text-teal-600"
          />

          <h2 className="text-lg font-semibold">
            Account Overview
          </h2>

        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">

          <div className="rounded-xl bg-green-50 p-5">

            <p className="text-sm text-green-700">
              Active Accounts
            </p>

            <p className="mt-2 text-3xl font-bold text-green-700">
              {activeUsers}
            </p>

          </div>

          <div className="rounded-xl bg-red-50 p-5">

            <p className="text-sm text-red-700">
              Inactive Accounts
            </p>

            <p className="mt-2 text-3xl font-bold text-red-700">
              {inactiveUsers}
            </p>

          </div>

        </div>

        <div className="mt-6 flex justify-between text-sm">

          <span className="text-slate-500">
            Active account percentage
          </span>

          <span className="font-semibold text-teal-700">
            {activePercentage}%
          </span>

        </div>

        <div
          role="progressbar"
          aria-label="Active account percentage"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={activePercentage}
          className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100"
        >

          <div
            className="h-full rounded-full bg-teal-600"
            style={{
              width: `${activePercentage}%`,
            }}
          />

        </div>

      </section>


      {/* Recently registered users */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div>

            <h2 className="text-lg font-semibold">
              Recently Registered Users
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Latest accounts registered on PillSync.
            </p>

          </div>

          <Link
            to="/admin/users"
            className="flex items-center gap-2 rounded-xl bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-100"
          >

            View All

            <ArrowUpRight size={16} />

          </Link>

        </div>

        <div className="mt-5 divide-y divide-slate-100">

          {recentUsers.map((item) => (

            <div
              key={item.id}
              className="flex flex-wrap items-center gap-4 py-4"
            >

              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700">

                <UserRound size={21} />

              </div>

              <div className="min-w-0 flex-1">

                <h3 className="break-words font-semibold">
                  {item.full_name}
                </h3>

                <p className="mt-1 break-all text-sm text-slate-500">
                  {item.email}
                </p>

              </div>

              <span className="text-sm capitalize text-slate-500">
                {item.role}
              </span>

              <StatusBadge active={item.is_active} />

            </div>

          ))}

          {recentUsers.length === 0 && (

            <p className="py-6 text-center text-sm text-slate-500">
              No users registered.
            </p>

          )}

        </div>

      </section>


      {/* Quick actions */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <h2 className="text-lg font-semibold">
          Quick Actions
        </h2>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">

          {quickActions.map((item) => (

            <Link
              key={item.path}
              to={item.path}
              className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 hover:bg-teal-50"
            >

              <div className="rounded-xl bg-teal-50 p-3 text-teal-600">

                <item.icon size={23} />

              </div>

              <span className="flex-1 font-medium">
                {item.label}
              </span>

              <ArrowUpRight
                size={17}
                className="text-slate-400"
              />

            </Link>

          ))}

        </div>

      </section>

    </div>
  )
}