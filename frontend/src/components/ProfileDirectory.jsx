import { useState, useEffect } from 'react'

import {
  Users,
  Search,
  Mail,
  UserRound,
  RefreshCw,
} from 'lucide-react'

import LoadingSpinner from './LoadingSpinner'
import StatusBadge from './StatusBadge'

import {
  getErrorMessage,
} from '../utils/errorHandler'


export default function ProfileDirectory({
  title,
  description,
  role,
  fetchProfiles,
}) {
  const [profiles, setProfiles] = useState([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [reloadKey, setReloadKey] = useState(0)


  useEffect(() => {
    let cancelled = false

    async function loadProfiles() {
      setLoading(true)
      setError('')

      try {
        const data = await fetchProfiles()

        if (!cancelled) {
          setProfiles(data)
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

    loadProfiles()

    return () => {
      cancelled = true
    }

  }, [fetchProfiles, reloadKey])


  const filteredProfiles = profiles.filter(
    (profile) => {
      const query = search.trim().toLowerCase()

      const matchesSearch =
        profile.full_name.toLowerCase().includes(query)
        || profile.email.toLowerCase().includes(query)

      const matchesStatus =
        statusFilter === 'all'
        || (
          statusFilter === 'active'
            ? profile.is_active
            : !profile.is_active
        )

      return matchesSearch && matchesStatus
    }
  )


  if (loading) {
    return (
      <LoadingSpinner
        message={`Loading ${title.toLowerCase()}...`}
      />
    )
  }


  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">

        {error}

        <button
          onClick={() => setReloadKey((key) => key + 1)}
          className="ml-3 font-semibold underline"
        >
          Retry
        </button>

      </div>
    )
  }


  return (
    <div className="space-y-6">

      {/* Page heading */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <h1 className="text-3xl font-bold">
            {title}
          </h1>

          <p className="mt-2 text-slate-500">
            {description}
          </p>

        </div>

        <button
          onClick={() => setReloadKey((key) => key + 1)}
          className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium hover:bg-slate-50"
        >

          <RefreshCw size={17} />

          Refresh

        </button>

      </div>


      {/* Count and filters */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-teal-50 p-3 text-teal-600">

              <Users size={26} />

            </div>

            <div>

              <p className="text-2xl font-bold">
                {profiles.length}
              </p>

              <p className="text-sm text-slate-500">
                Registered {title.toLowerCase()}
              </p>

            </div>

          </div>

          <div className="flex w-full flex-wrap gap-3 lg:w-auto">

            <div className="relative min-w-0 flex-1 basis-56 lg:w-72">

              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search by name or email..."
                aria-label={`Search ${title.toLowerCase()}`}
                className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 text-sm outline-none focus:border-teal-500"
              />

            </div>

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              aria-label="Filter by account status"
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm"
            >

              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>

            </select>

          </div>

        </div>

      </section>


      {/* Profile cards */}

      {filteredProfiles.length > 0 ? (

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">

          {filteredProfiles.map((profile) => {

            const initials = profile.full_name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((name) => name[0])
              .join('')
              .toUpperCase()

            return (

              <article
                key={profile.profile_id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >

                <div className="flex items-start gap-4">

                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xl font-bold text-teal-700">

                    {initials}

                  </div>

                  <div className="min-w-0 flex-1">

                    <h2 className="break-words text-lg font-semibold">
                      {profile.full_name}
                    </h2>

                    <div className="mt-2 flex items-center gap-2 text-sm text-slate-500">

                      <Mail
                        size={15}
                        className="shrink-0"
                      />

                      <span className="break-all">
                        {profile.email}
                      </span>

                    </div>

                  </div>

                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">

                  <span className="inline-flex items-center gap-1 text-xs capitalize text-slate-500">

                    <UserRound size={14} />

                    {role}

                  </span>

                  <StatusBadge active={profile.is_active} />

                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">

                  <div>

                    <p className="text-xs text-slate-400">
                      Profile ID
                    </p>

                    <p className="mt-1 font-semibold">
                      #{profile.profile_id}
                    </p>

                  </div>

                  <div>

                    <p className="text-xs text-slate-400">
                      User ID
                    </p>

                    <p className="mt-1 font-semibold">
                      #{profile.user_id}
                    </p>

                  </div>

                </div>

              </article>

            )
          })}

        </div>

      ) : (

        <section className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">

          <Users
            size={45}
            className="mx-auto text-slate-300"
          />

          <h2 className="mt-4 text-lg font-semibold">
            No matching profiles
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            No profiles match the current search or filters.
          </p>

        </section>

      )}

      <p className="text-sm text-slate-500">

        Showing {filteredProfiles.length} of {profiles.length} profiles

      </p>

    </div>
  )
}