import { useState } from 'react'
import {
  Link,
  Navigate,
  useNavigate,
} from 'react-router-dom'

import {
  Mail,
  ArrowRight,
  LoaderCircle,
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


export default function Login() {
  const { user, login } = useAuth()

  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)


  async function handleSubmit(event) {
    event.preventDefault()

    if (busy) return

    setBusy(true)

    try {
      const loggedInUser = await login(
        email.trim(),
        password
      )

      toast.success(
        `Welcome, ${loggedInUser.full_name}!`
      )

      navigate(
        getRoleDashboard(loggedInUser.role),
        { replace: true }
      )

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

      <h1 className="text-4xl font-bold tracking-tight text-slate-900">
        Welcome back
      </h1>

      <p className="mt-3 text-slate-500">
        Sign in to your PillSync account.
      </p>


      <form
        onSubmit={handleSubmit}
        className="mt-10 space-y-6"
      >

        {/* Email */}

        <div>

          <label
            htmlFor="email"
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
              id="email"
              type="email"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              placeholder="Enter your email"
              autoComplete="username"
              required
              className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-4 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />

          </div>

        </div>


        {/* Password */}

        <PasswordInput
          value={password}
          onChange={(event) =>
            setPassword(event.target.value)
          }
        />


        {/* Login button */}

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
              Signing in...
            </>
          ) : (
            <>
              Sign in
              <ArrowRight size={20} />
            </>
          )}

        </button>

      </form>


      <p className="mt-8 text-center text-sm text-slate-500">
        Don't have an account?{' '}

        <Link
          to="/register"
          className="font-semibold text-teal-700 hover:underline"
        >
          Create an account
        </Link>
      </p>


      <div className="mt-10 border-t border-slate-200 pt-6 text-center text-xs text-slate-400">
        Patient · Caregiver · Administrator
      </div>

    </AuthLayout>
  )
}