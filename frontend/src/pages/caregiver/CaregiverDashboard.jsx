import {
  useState,
  useEffect,
} from 'react'

import { Link } from 'react-router-dom'

import {
  Users,
  UserRound,
  ShieldCheck,
  ArrowUpRight,
} from 'lucide-react'

import useAuth from '../../hooks/useAuth'

import StatCard from '../../components/StatCard'
import LoadingSpinner from '../../components/LoadingSpinner'

import {
  getCaregiverProfile,
  getAssignedPatients,
} from '../../api/caregiver'

import {
  getErrorMessage,
} from '../../utils/errorHandler'


export default function CaregiverDashboard() {
  const { user } = useAuth()

  const [profile, setProfile] = useState(null)
  const [patients, setPatients] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')


  useEffect(() => {
    let cancelled = false

    async function loadDashboard() {
      try {
        const [
          profileData,
          patientData,
        ] = await Promise.all([
          getCaregiverProfile(),
          getAssignedPatients(),
        ])

        if (!cancelled) {
          setProfile(profileData)
          setPatients(patientData)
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
        message="Loading caregiver dashboard..."
      />
    )
  }


  if (error || !profile) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">

        {error || 'Unable to load dashboard.'}

        <button
          onClick={() => window.location.reload()}
          className="ml-3 font-semibold underline"
        >
          Retry
        </button>

      </div>
    )
  }


  const profileFields = [
    profile.full_name,
    profile.email,
    profile.contact_number,
  ]

  const completedFields =
    profileFields.filter(Boolean).length

  const completionPercentage = Math.round(
    (completedFields / profileFields.length) * 100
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
            Welcome, {profile.full_name}!
          </h1>

          <p className="mt-2 text-slate-500">
            Here is an overview of your care network.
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
              Caregiver Portal
            </p>

            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              Supporting better healthcare.
            </h2>

            <p className="mt-3 max-w-lg text-sm leading-relaxed text-teal-100 sm:text-base">
              Stay connected with your assigned
              patients and support their healthcare
              journey with PillSync.
            </p>

          </div>

          <div className="hidden rounded-full bg-white/10 p-7 sm:block">

            <Users
              size={65}
              strokeWidth={1.5}
            />

          </div>

        </div>

      </section>


      {/* Live statistics */}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">

        <StatCard
          title="Account Status"
          value={
            user.is_active
              ? 'Active'
              : 'Inactive'
          }
          description="Current account status"
          icon={ShieldCheck}
          color="green"
        />

        <StatCard
          title="Assigned Patients"
          value={patients.length}
          description="Patients assigned to your care"
          icon={Users}
          color="teal"
        />

        <StatCard
          title="Profile Completion"
          value={`${completionPercentage}%`}
          description={`${completedFields} of 3 profile fields completed`}
          icon={UserRound}
          color="blue"
        />

      </div>


      {/* Profile completion */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex items-center justify-between gap-4">

          <div>

            <h2 className="text-lg font-semibold">
              Your Profile
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Keep your caregiver information up to date.
            </p>

          </div>

          <span className="text-xl font-bold text-teal-700">
            {completionPercentage}%
          </span>

        </div>

        <div
          role="progressbar"
          aria-label="Profile completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completionPercentage}
          className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100"
        >

          <div
            className="h-full rounded-full bg-teal-600"
            style={{
              width: `${completionPercentage}%`,
            }}
          />

        </div>

        <Link
          to="/caregiver/profile"
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-700 hover:underline"
        >

          {completionPercentage === 100
            ? 'View Profile'
            : 'Complete Your Profile'}

          <ArrowUpRight size={17} />

        </Link>

      </section>


      {/* Assigned patients */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div>

            <h2 className="text-lg font-semibold">
              My Assigned Patients
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Patients currently assigned to your care.
            </p>

          </div>

          <Link
            to="/caregiver/patients"
            className="flex items-center gap-2 rounded-xl bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-100"
          >

            View All

            <ArrowUpRight size={16} />

          </Link>

        </div>


        {patients.length > 0 ? (

          <div className="mt-5 divide-y divide-slate-100">

            {patients.slice(0, 4).map((patient) => (

              <div
                key={patient.profile_id}
                className="flex flex-wrap items-center gap-4 py-4"
              >

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-100 font-bold text-teal-700">

                  {patient.full_name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((name) => name[0])
                    .join('')
                    .toUpperCase()}

                </div>

                <div className="min-w-0 flex-1">

                  <h3 className="font-semibold text-slate-900">
                    {patient.full_name}
                  </h3>

                  <p className="mt-1 break-all text-sm text-slate-500">
                    {patient.email}
                  </p>

                </div>

                <Link
                  to={`/caregiver/patients/${patient.profile_id}`}
                  className="flex items-center gap-2 rounded-lg bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-100"
                >

                  View Patient

                  <ArrowUpRight size={16} />

                </Link>

              </div>

            ))}

          </div>

        ) : (

          <div className="py-12 text-center">

            <Users
              size={42}
              className="mx-auto text-slate-300"
            />

            <h3 className="mt-4 font-semibold">
              No patients assigned yet
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Your assigned patients will appear here
              when an administrator creates an assignment.
            </p>

          </div>

        )}

      </section>


      {/* Quick actions */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <h2 className="text-lg font-semibold">
          Quick Actions
        </h2>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">

          <Link
            to="/caregiver/profile"
            className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 hover:bg-teal-50"
          >

            <UserRound className="text-teal-600" />

            <span className="flex-1 font-medium">
              My Profile
            </span>

            <ArrowUpRight
              size={17}
              className="text-slate-400"
            />

          </Link>

          <Link
            to="/caregiver/patients"
            className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 hover:bg-teal-50"
          >

            <Users className="text-teal-600" />

            <span className="flex-1 font-medium">
              Assigned Patients
            </span>

            <ArrowUpRight
              size={17}
              className="text-slate-400"
            />

          </Link>

        </div>

      </section>

    </div>
  )
}