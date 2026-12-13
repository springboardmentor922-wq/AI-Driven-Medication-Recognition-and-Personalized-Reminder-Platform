import {
  useState,
  useEffect,
} from 'react'

import { Link } from 'react-router-dom'

import {
  HeartPulse,
  UserRound,
  ShieldCheck,
  ArrowUpRight,
  Plus,
} from 'lucide-react'

import useAuth from '../../hooks/useAuth'

import StatCard from '../../components/StatCard'
import LoadingSpinner from '../../components/LoadingSpinner'
import ErrorState from '../../components/ErrorState'

import {
  getPatientProfile,
  getHealthConditions,
} from '../../api/patient'

import {
  getErrorMessage,
} from '../../utils/errorHandler'


export default function PatientDashboard() {
  const { user } = useAuth()

  const [profile, setProfile] = useState(null)
  const [conditions, setConditions] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')


  useEffect(() => {
    let cancelled = false

    async function loadDashboard() {
      try {
        const [
          profileData,
          conditionsData,
        ] = await Promise.all([
          getPatientProfile(),
          getHealthConditions(),
        ])

        if (!cancelled) {
          setProfile(profileData)
          setConditions(conditionsData)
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
        message="Loading your dashboard..."
      />
    )
  }


  if (error || !profile) {
  return (
    <ErrorState
      title="Unable to load dashboard"
      message={
        error || 'Your profile information is unavailable.'
      }
      onRetry={() => window.location.reload()}
    />
  )
}


  // Calculate profile completion

  const profileFields = [
    profile.full_name,
    profile.email,
    profile.contact_number,
    profile.date_of_birth,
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
            Here is an overview of your health workspace.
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
              Patient Portal
            </p>

            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              Your health comes first.
            </h2>

            <p className="mt-3 max-w-lg text-sm leading-relaxed text-teal-100 sm:text-base">
              Stay organized and manage your personal
              health information with PillSync.
            </p>

          </div>


          <div className="hidden rounded-full bg-white/10 p-7 sm:block">

            <HeartPulse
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
          title="Health Conditions"
          value={conditions.length}
          description="Total recorded conditions"
          icon={HeartPulse}
          color="teal"
        />


        <StatCard
          title="Profile Completion"
          value={`${completionPercentage}%`}
          description={`${completedFields} of 4 profile fields completed`}
          icon={UserRound}
          color="blue"
        />

      </div>


      {/* Profile completion section */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>

            <h2 className="text-lg font-semibold">
              Your Profile
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Keep your personal information up to date.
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
            className="h-full rounded-full bg-teal-600 transition-all"
            style={{
              width: `${completionPercentage}%`,
            }}
          />

        </div>


        <Link
          to="/patient/profile"
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-700 hover:underline"
        >

          {completionPercentage === 100
            ? 'View Profile'
            : 'Complete Your Profile'}

          <ArrowUpRight size={17} />

        </Link>

      </section>


      {/* Recent health conditions */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div>

            <h2 className="text-lg font-semibold">
              My Health Conditions
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Your recorded health information.
            </p>

          </div>


          <Link
            to="/patient/health-conditions"
            className="flex items-center gap-2 rounded-xl bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-100"
          >

            View All

            <ArrowUpRight size={16} />

          </Link>

        </div>


        {conditions.length > 0 ? (

          <div className="mt-5 divide-y divide-slate-100">

            {[...conditions]
              .sort((a, b) =>
                new Date(b.created_at)
                - new Date(a.created_at)
              )
              .slice(0, 3)
              .map((condition) => (

                <div
                  key={condition.id}
                  className="flex items-start gap-4 py-4"
                >

                  <div className="rounded-xl bg-teal-50 p-3 text-teal-600">

                    <HeartPulse size={21} />

                  </div>


                  <div className="min-w-0 flex-1">

                    <h3 className="break-words font-semibold">
                      {condition.condition_name}
                    </h3>

                    <p className="mt-1 break-words text-sm text-slate-500">
                      {condition.description
                        || 'No description provided.'}
                    </p>

                  </div>

                </div>

              ))}

          </div>

        ) : (

          <div className="py-10 text-center">

            <HeartPulse
              size={36}
              className="mx-auto text-slate-300"
            />

            <p className="mt-3 text-sm text-slate-500">
              No health conditions recorded yet.
            </p>

            <Link
              to="/patient/health-conditions"
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-teal-700"
            >

              <Plus size={17} />

              Manage Health Conditions

            </Link>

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
            to="/patient/profile"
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
            to="/patient/health-conditions"
            className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 hover:bg-teal-50"
          >

            <HeartPulse className="text-teal-600" />

            <span className="flex-1 font-medium">
              Health Conditions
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