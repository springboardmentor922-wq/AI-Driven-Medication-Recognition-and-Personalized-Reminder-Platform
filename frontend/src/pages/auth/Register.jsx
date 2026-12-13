import { useState } from 'react'

import {
  Link,
  Navigate,
  useNavigate,
} from 'react-router-dom'

import {
  HeartPulse,
  Users,
  UserRound,
  Mail,
  CheckCircle2,
  LoaderCircle,
  ArrowRight,
} from 'lucide-react'

import toast from 'react-hot-toast'

import AuthLayout from '../../layouts/AuthLayout'
import PasswordInput from '../../components/PasswordInput'

import useAuth from '../../hooks/useAuth'

import {
  getErrorMessage,
} from '../../utils/errorHandler'

import {
  getRoleDashboard,
} from '../../utils/roleRoutes'


const inputClass =
  'w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100'


const roles = [
  {
    value: 'patient',
    title: 'Patient',
    description: 'Manage my health',
    icon: HeartPulse,
  },
  {
    value: 'caregiver',
    title: 'Caregiver',
    description: 'Support patients',
    icon: Users,
  },
]


export default function Register() {
  const { user, register } = useAuth()

  const navigate = useNavigate()

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    role: 'patient',
  })

  const [busy, setBusy] = useState(false)


  function updateField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }))
  }


  async function handleSubmit(event) {
    event.preventDefault()

    if (busy) return

    if (form.full_name.trim().length < 2) {
      toast.error('Please enter your full name.')
      return
    }

    if (
      form.password.length < 8 ||
      form.password.length > 128
    ) {
      toast.error(
        'Password must contain 8 to 128 characters.'
      )
      return
    }

    if (form.password !== form.confirm_password) {
      toast.error('Passwords do not match.')
      return
    }

    setBusy(true)

    try {
      await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      })

      toast.success(
        'Account created successfully. Please sign in.'
      )

      navigate('/login', { replace: true })

    } catch (error) {
      toast.error(getErrorMessage(error))

    } finally {
      setBusy(false)
    }
  }


  if (user) {
    return (
      <Navigate
        to={getRoleDashboard(user.role)}
        replace
      />
    )
  }


  return (
    <AuthLayout>

      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Create your account
      </h1>

      <p className="mt-2 text-slate-500">
        Start your healthcare journey with PillSync.
      </p>


      <form
        onSubmit={handleSubmit}
        className="mt-7 space-y-5"
      >

        {/* Role selection */}

        <div>

          <p className="mb-3 text-sm font-medium text-slate-700">
            I want to register as
          </p>

          <div className="grid grid-cols-2 gap-3">

            {roles.map((role) => {

              const selected =
                form.role === role.value

              return (
                <button
                  key={role.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    updateField('role', role.value)
                  }
                  className={`relative rounded-xl border-2 p-4 text-left transition ${
                    selected
                      ? 'border-teal-500 bg-teal-50'
                      : 'border-slate-200 hover:border-teal-300'
                  }`}
                >

                  <role.icon
                    size={25}
                    className={
                      selected
                        ? 'text-teal-600'
                        : 'text-slate-500'
                    }
                  />

                  {selected && (
                    <CheckCircle2
                      size={17}
                      className="absolute right-3 top-3 text-teal-600"
                    />
                  )}

                  <p className="mt-2 font-semibold">
                    {role.title}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {role.description}
                  </p>

                </button>
              )
            })}

          </div>

        </div>


        {/* Full name */}

        <div>

          <label
            htmlFor="full_name"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Full name
          </label>

          <div className="relative">

            <UserRound
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              id="full_name"
              type="text"
              value={form.full_name}
              onChange={(event) =>
                updateField(
                  'full_name',
                  event.target.value
                )
              }
              placeholder="Enter your full name"
              autoComplete="name"
              maxLength={100}
              required
              className={inputClass}
            />

          </div>

        </div>


        {/* Email */}

        <div>

          <label
            htmlFor="register_email"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Email address
          </label>

          <div className="relative">

            <Mail
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              id="register_email"
              type="email"
              value={form.email}
              onChange={(event) =>
                updateField(
                  'email',
                  event.target.value
                )
              }
              placeholder="Enter your email"
              autoComplete="email"
              required
              className={inputClass}
            />

          </div>

        </div>


        {/* Password */}

        <PasswordInput
          value={form.password}
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          onChange={(event) =>
            updateField(
              'password',
              event.target.value
            )
          }
        />


        {/* Confirm password */}

        <PasswordInput
          label="Confirm password"
          value={form.confirm_password}
          autoComplete="new-password"
          placeholder="Re-enter your password"
          onChange={(event) =>
            updateField(
              'confirm_password',
              event.target.value
            )
          }
        />


        {/* Register button */}

        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3.5 font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
        >

          {busy ? (
            <>
              <LoaderCircle
                size={20}
                className="animate-spin"
              />
              Creating account...
            </>
          ) : (
            <>
              Create account
              <ArrowRight size={20} />
            </>
          )}

        </button>

      </form>


      <p className="mt-6 text-center text-sm text-slate-500">
        Already have an account?{' '}

        <Link
          to="/login"
          className="font-semibold text-teal-700 hover:underline"
        >
          Sign in
        </Link>

      </p>

    </AuthLayout>
  )
}