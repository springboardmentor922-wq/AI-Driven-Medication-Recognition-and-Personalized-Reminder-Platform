import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { homeFor, useAuth } from '../auth/AuthContext'
import { errorMessage } from '../api'
import AuthShell from '../components/AuthShell'
import { Alert, Button, Field } from '../components/ui'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={homeFor(user.role)} replace />

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const u = await login(form.email, form.password)
      navigate(homeFor(u.role), { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell headline="Never miss a dose. Never run out." sub="One calm place for patients and caregivers to manage medicines, together.">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-3xl font-extrabold tracking-tight">Welcome back</h2>
          <p className="text-[15px] text-muted">Log in to continue to your dashboard.</p>
        </div>
        {location.state?.registered && <Alert kind="ok">Account created. Please log in.</Alert>}
        <Alert>{error}</Alert>
        <Field id="email" type="email" label="Email" placeholder="you@example.com" value={form.email} onChange={set('email')} required autoComplete="email" />
        <Field id="password" type="password" label="Password" placeholder="Enter your password" value={form.password} onChange={set('password')} required autoComplete="current-password" />
        <Button type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</Button>
        <p className="text-center text-[15px] text-muted">
          New to PillSync? <Link to="/register" className="font-bold text-brand hover:underline">Create an account</Link>
        </p>
      </form>
    </AuthShell>
  )
}
