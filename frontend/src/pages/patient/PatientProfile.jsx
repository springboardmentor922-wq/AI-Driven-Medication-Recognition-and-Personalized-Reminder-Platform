import {
  useState,
  useEffect,
} from 'react'

import {
  UserRound,
  Mail,
  Phone,
  CalendarDays,
  Save,
  ShieldCheck,
  LoaderCircle,
} from 'lucide-react'

import toast from 'react-hot-toast'

import useAuth from '../../hooks/useAuth'

import LoadingSpinner from '../../components/LoadingSpinner'

import {
  getPatientProfile,
  updatePatientProfile,
} from '../../api/patient'

import {
  getErrorMessage,
} from '../../utils/errorHandler'


const inputClass =
  'w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100'


export default function PatientProfile() {
  const { refreshUser } = useAuth()

  const [profile, setProfile] = useState(null)

  const [form, setForm] = useState({
    full_name: '',
    contact_number: '',
    date_of_birth: '',
  })

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')


  useEffect(() => {
    let cancelled = false

    async function loadProfile() {
      try {
        const data = await getPatientProfile()

        if (!cancelled) {
          setProfile(data)

          setForm({
            full_name: data.full_name,
            contact_number: data.contact_number || '',
            date_of_birth: data.date_of_birth || '',
          })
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

    loadProfile()

    return () => {
      cancelled = true
    }

  }, [])


  function updateField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }))
  }


  async function handleSubmit(event) {
    event.preventDefault()

    if (saving) return

    if (form.full_name.trim().length < 2) {
      toast.error('Please enter a valid full name.')
      return
    }

    setSaving(true)

    try {
      const updatedProfile =
        await updatePatientProfile({
          full_name: form.full_name.trim(),
          contact_number:
            form.contact_number.trim() || null,
          date_of_birth:
            form.date_of_birth || null,
        })

      setProfile(updatedProfile)

      setForm({
        full_name: updatedProfile.full_name,
        contact_number:
          updatedProfile.contact_number || '',
        date_of_birth:
          updatedProfile.date_of_birth || '',
      })

      toast.success('Profile updated successfully')

      try {
        await refreshUser()
      } catch {
        toast.error(
          'Profile saved. Refresh the page to update your account header.'
        )
      }

    } catch (error) {
      toast.error(getErrorMessage(error))

    } finally {
      setSaving(false)
    }
  }


  function resetForm() {
    setForm({
      full_name: profile.full_name,
      contact_number:
        profile.contact_number || '',
      date_of_birth:
        profile.date_of_birth || '',
    })
  }


  if (loading) {
    return (
      <LoadingSpinner message="Loading your profile..." />
    )
  }


  if (error || !profile) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">

        {error || 'Unable to load your profile.'}

        <button
          onClick={() => window.location.reload()}
          className="ml-3 font-semibold underline"
        >
          Retry
        </button>

      </div>
    )
  }


  const initials = profile.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name[0])
    .join('')
    .toUpperCase()


  const today = new Date()

  const maxDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')


  return (
    <div className="space-y-7">

      {/* Page heading */}

      <div>

        <h1 className="text-3xl font-bold text-slate-900">
          My Profile
        </h1>

        <p className="mt-2 text-slate-500">
          View and manage your personal information.
        </p>

      </div>


      {/* Profile summary */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center gap-5">

          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-teal-100 text-3xl font-bold text-teal-700">

            {initials}

          </div>


          <div className="min-w-0 flex-1">

            <h2 className="text-2xl font-bold text-slate-900">
              {profile.full_name}
            </h2>

            <p className="mt-1 break-all text-sm text-slate-500">
              {profile.email}
            </p>

            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700">

              <ShieldCheck size={14} />

              Patient Account

            </div>

          </div>

        </div>

      </section>


      {/* Profile form */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">

        <h2 className="text-xl font-semibold text-slate-900">
          Personal Information
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Update your basic profile details.
        </p>


        <form
          onSubmit={handleSubmit}
          className="mt-7"
        >

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">


            {/* Full name */}

            <div>

              <label
                htmlFor="profile_name"
                className="mb-2 block text-sm font-medium"
              >
                Full name
              </label>

              <div className="relative">

                <UserRound
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  id="profile_name"
                  value={form.full_name}
                  onChange={(event) =>
                    updateField(
                      'full_name',
                      event.target.value
                    )
                  }
                  maxLength={100}
                  required
                  className={inputClass}
                />

              </div>

            </div>


            {/* Email */}

            <div>

              <label
                htmlFor="profile_email"
                className="mb-2 block text-sm font-medium"
              >
                Email address
              </label>

              <div className="relative">

                <Mail
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  id="profile_email"
                  type="email"
                  value={profile.email}
                  readOnly
                  className={`${inputClass} cursor-not-allowed bg-slate-100 text-slate-500`}
                />

              </div>

              <p className="mt-2 text-xs text-slate-400">
                Registered email cannot be changed here.
              </p>

            </div>


            {/* Contact number */}

            <div>

              <label
                htmlFor="contact_number"
                className="mb-2 block text-sm font-medium"
              >
                Contact number
              </label>

              <div className="relative">

                <Phone
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  id="contact_number"
                  type="tel"
                  value={form.contact_number}
                  onChange={(event) =>
                    updateField(
                      'contact_number',
                      event.target.value
                    )
                  }
                  placeholder="Enter contact number"
                  maxLength={20}
                  className={inputClass}
                />

              </div>

            </div>


            {/* Date of birth */}

            <div>

              <label
                htmlFor="date_of_birth"
                className="mb-2 block text-sm font-medium"
              >
                Date of birth
              </label>

              <div className="relative">

                <CalendarDays
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  id="date_of_birth"
                  type="date"
                  value={form.date_of_birth}
                  max={maxDate}
                  onChange={(event) =>
                    updateField(
                      'date_of_birth',
                      event.target.value
                    )
                  }
                  className={inputClass}
                />

              </div>

            </div>

          </div>


          {/* Form actions */}

          <div className="mt-8 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-6">

            <button
              type="button"
              onClick={resetForm}
              disabled={saving}
              className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              Reset
            </button>


            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >

              {saving ? (
                <LoaderCircle
                  size={18}
                  className="animate-spin"
                />
              ) : (
                <Save size={18} />
              )}

              {saving ? 'Saving...' : 'Save Changes'}

            </button>

          </div>

        </form>

      </section>

    </div>
  )
}