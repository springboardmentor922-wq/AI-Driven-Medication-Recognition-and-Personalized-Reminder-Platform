import {
  useState,
  useEffect,
} from 'react'

import {
  Link,
  useParams,
} from 'react-router-dom'

import {
  ArrowLeft,
  UserRound,
  Mail,
  Phone,
  CalendarDays,
  HeartPulse,
  ShieldCheck,
  LockKeyhole,
} from 'lucide-react'

import LoadingSpinner from '../../components/LoadingSpinner'

import {
  getAssignedPatient,
  getAssignedPatientConditions,
} from '../../api/caregiver'

import {
  getErrorMessage,
} from '../../utils/errorHandler'

function InformationItem({
  label,
  value,
  icon: Icon,
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">

      <div className="rounded-lg bg-white p-2 text-teal-600">

        <Icon size={20} />

      </div>

      <div className="min-w-0">

        <p className="text-sm text-slate-500">
          {label}
        </p>

        <p className="mt-1 break-words font-medium text-slate-900">
          {value || 'Not provided'}
        </p>

      </div>

    </div>
  )
}

export default function PatientDetails() {
  const { patientId } = useParams()

  const [patient, setPatient] = useState(null)
  const [conditions, setConditions] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadPatient() {
      setLoading(true)
      setError('')
      setPatient(null)
      setConditions([])

      try {
        const [
          patientData,
          conditionData,
        ] = await Promise.all([
          getAssignedPatient(patientId),
          getAssignedPatientConditions(patientId),
        ])

        if (!cancelled) {
          setPatient(patientData)
          setConditions(conditionData)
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

    loadPatient()

    return () => {
      cancelled = true
    }

  }, [patientId])

  if (loading) {
    return (
      <LoadingSpinner
        message="Loading patient details..."
      />
    )
  }

  if (error || !patient) {
    return (
      <div className="space-y-5">

        <Link
          to="/caregiver/patients"
          className="inline-flex items-center gap-2 text-sm font-medium text-teal-700 hover:underline"
        >

          <ArrowLeft size={18} />

          Back to Assigned Patients

        </Link>

        <section className="rounded-2xl border border-red-200 bg-white p-12 text-center shadow-sm">

          <LockKeyhole
            size={44}
            className="mx-auto text-red-500"
          />

          <h2 className="mt-4 text-xl font-semibold">
            Unable to View Patient
          </h2>

          <p className="mt-3 text-sm text-slate-500">

            {error || 'Patient information is unavailable.'}

          </p>

          <Link
            to="/caregiver/patients"
            className="mt-6 inline-flex rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700"
          >

            Return to Assigned Patients

          </Link>

        </section>

      </div>
    )
  }

  const initials = patient.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name[0])
    .join('')
    .toUpperCase()

  const formattedDate = patient.date_of_birth
    ? patient.date_of_birth
      .split('-')
      .reverse()
      .join('-')
    : null

  return (
    <div className="space-y-7">

      {/* Back navigation */}

      <Link
        to="/caregiver/patients"
        className="inline-flex items-center gap-2 text-sm font-medium text-teal-700 hover:underline"
      >

        <ArrowLeft size={18} />

        Back to Assigned Patients

      </Link>

      {/* Heading */}

      <div>

        <h1 className="text-3xl font-bold text-slate-900">
          Patient Details
        </h1>

        <p className="mt-2 text-slate-500">
          View your assigned patient's information
          and recorded health conditions.
        </p>

      </div>

      {/* Patient summary */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center gap-5">

          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-teal-100 text-3xl font-bold text-teal-700">

            {initials}

          </div>

          <div className="min-w-0 flex-1">

            <h2 className="text-2xl font-bold">
              {patient.full_name}
            </h2>

            <p className="mt-1 break-all text-sm text-slate-500">
              {patient.email}
            </p>

            <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700">

              <ShieldCheck size={15} />

              Assigned Patient

            </span>

          </div>

          <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2 text-sm text-slate-600">

            <LockKeyhole size={17} />

            Read-only access

          </div>

        </div>

      </section>

      {/* Personal information */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <h2 className="text-xl font-semibold">
          Personal Information
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Information provided by the patient.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">

          <InformationItem
            label="Full name"
            value={patient.full_name}
            icon={UserRound}
          />

          <InformationItem
            label="Email address"
            value={patient.email}
            icon={Mail}
          />

          <InformationItem
            label="Contact number"
            value={patient.contact_number}
            icon={Phone}
          />

          <InformationItem
            label="Date of birth"
            value={formattedDate}
            icon={CalendarDays}
          />

        </div>

      </section>

      {/* Health conditions */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>

            <h2 className="text-xl font-semibold">
              Health Conditions
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Patient-recorded health conditions.
            </p>

          </div>

          <span className="rounded-full bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-700">

            {conditions.length} Recorded

          </span>

        </div>

        {conditions.length > 0 ? (

          <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">

            {conditions.map((condition) => (

              <article
                key={condition.id}
                className="rounded-xl border border-slate-200 p-5"
              >

                <div className="flex items-start gap-4">

                  <div className="shrink-0 rounded-xl bg-teal-50 p-3 text-teal-600">

                    <HeartPulse size={25} />

                  </div>

                  <div className="min-w-0 flex-1">

                    <h3 className="break-words font-semibold">
                      {condition.condition_name}
                    </h3>

                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-500">

                      {condition.description
                        || 'No description provided.'}

                    </p>

                    <p className="mt-4 text-xs text-slate-400">

                      Recorded on{' '}

                      {new Date(
                        condition.created_at
                      ).toLocaleDateString('en-IN')}

                    </p>

                  </div>

                </div>

              </article>

            ))}

          </div>

        ) : (

          <div className="py-12 text-center">

            <HeartPulse
              size={42}
              className="mx-auto text-slate-300"
            />

            <p className="mt-4 text-sm text-slate-500">
              No health conditions have been recorded
              by this patient.
            </p>

          </div>

        )}

      </section>

      {/* Read-only information */}

      <section className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-5 text-blue-800">

        <LockKeyhole
          size={21}
          className="shrink-0"
        />

        <div>

          <h3 className="text-sm font-semibold">
            Read-only access
          </h3>

          <p className="mt-1 text-sm leading-relaxed">
            You can view information belonging to
            patients assigned to your care. Patient
            profiles and health conditions can only
            be updated through the patient's own
            account.
          </p>

        </div>

      </section>

    </div>
  )
}