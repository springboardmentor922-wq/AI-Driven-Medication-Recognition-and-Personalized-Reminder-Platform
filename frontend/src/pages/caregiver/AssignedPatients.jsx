import {
  useState,
  useEffect,
} from 'react'

import { Link } from 'react-router-dom'

import {
  Users,
  Search,
  Mail,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react'

import LoadingSpinner from '../../components/LoadingSpinner'

import {
  getAssignedPatients,
} from '../../api/caregiver'

import {
  getErrorMessage,
} from '../../utils/errorHandler'

export default function AssignedPatients() {
  const [patients, setPatients] = useState([])
  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadPatients() {
      try {
        const data = await getAssignedPatients()

        if (!cancelled) {
          setPatients(data)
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

    loadPatients()

    return () => {
      cancelled = true
    }

  }, [])

  const filteredPatients = patients.filter(
    (patient) => {
      const query = search.trim().toLowerCase()

      return (
        patient.full_name
          .toLowerCase()
          .includes(query)

        || patient.email
          .toLowerCase()
          .includes(query)
      )
    }
  )

  if (loading) {
    return (
      <LoadingSpinner
        message="Loading assigned patients..."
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

  return (
    <div className="space-y-6">

      {/* Page heading */}

      <div>

        <h1 className="text-3xl font-bold text-slate-900">
          Assigned Patients
        </h1>

        <p className="mt-2 text-slate-500">
          View and monitor the patients assigned
          to your care.
        </p>

      </div>

      {/* Count and search */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-teal-50 p-3 text-teal-600">

              <Users size={26} />

            </div>

            <div>

              <p className="text-2xl font-bold">
                {patients.length}
              </p>

              <p className="text-sm text-slate-500">
                Assigned patients
              </p>

            </div>

          </div>

          <div className="relative w-full sm:w-80">

            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search assigned patients"
              placeholder="Search by name or email..."
              className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />

          </div>

        </div>

      </section>

      {/* Patient cards */}

      {filteredPatients.length > 0 ? (

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">

          {filteredPatients.map((patient) => {

            const initials = patient.full_name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((name) => name[0])
              .join('')
              .toUpperCase()

            return (

              <article
                key={patient.profile_id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
              >

                <div className="flex items-start gap-4">

                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xl font-bold text-teal-700">

                    {initials}

                  </div>

                  <div className="min-w-0 flex-1">

                    <h2 className="break-words text-lg font-semibold text-slate-900">
                      {patient.full_name}
                    </h2>

                    <div className="mt-2 flex items-center gap-2 text-sm text-slate-500">

                      <Mail
                        size={15}
                        className="shrink-0"
                      />

                      <span className="break-all">
                        {patient.email}
                      </span>

                    </div>

                  </div>

                </div>

                <div className="mt-5 flex items-center justify-between gap-3">

                  <span className="text-xs text-slate-400">

                    Patient ID: #{patient.profile_id}

                  </span>

                  <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">

                    <ShieldCheck size={14} />

                    Assigned

                  </span>

                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">

                  <Link
                    to={`/caregiver/patients/${patient.profile_id}`}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-700"
                  >

                    View Patient Details

                    <ArrowUpRight size={18} />

                  </Link>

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

            {search.trim()
              ? 'No matching patients'
              : 'No patients assigned yet'}

          </h2>

          <p className="mt-2 text-sm text-slate-500">

            {search.trim()
              ? 'Try searching with a different name or email.'
              : 'Patients will appear here after an administrator assigns them to your care.'}

          </p>

        </section>

      )}

    </div>
  )
}