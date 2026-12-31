import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api, { errorMessage } from '../api'
import AuthShell from '../components/AuthShell'
import { Alert, Button, Field } from '../components/ui'

const ROLES = [
  { id: 'patient', name: 'Patient', desc: 'Track my own medicines' },
  { id: 'caregiver', name: 'Caregiver', desc: 'Look after someone else' },
]

export default function Register() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ full_name: '', email: '', password: '', role: 'patient' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const validate = () => {
    const e = {}
    if (form.full_name.trim().length < 2) e.full_name = 'Please enter your full name.'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Enter a valid email address.'
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))
      e.password = 'Use at least 8 characters with letters and numbers.'
    return e
  }

  const submit = async (ev) => {
    ev.preventDefault()
    setError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      await api.post('/auth/register', form)
      navigate('/login', { state: { registered: true } })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell headline="Set up in under a minute." sub="Pick who you are, and PillSync shows only what you need.">
      <form onSubmit={submit} noValidate className="flex w-full max-w-md flex-col gap-[18px]">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-3xl font-extrabold tracking-tight">Create your account</h2>
          <p className="text-[15px] text-muted">Choose an account type to get started.</p>
        </div>
        <Alert>{error}</Alert>
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account type">
          {ROLES.map((r) => {
            const on = form.role === r.id
            return (
              <button type="button" key={r.id} role="radio" aria-checked={on} onClick={() => setForm({ ...form, role: r.id })}
                className={`flex min-h-[76px] flex-col gap-1 rounded-2xl border-2 p-4 text-left ${on ? 'border-brand bg-brand-soft' : 'border-field bg-white'}`}>
                <span className="text-base font-bold">{r.name}</span>
                <span className="text-[13px] leading-snug text-muted">{r.desc}</span>
              </button>
            )
          })}
        </div>
        <Field id="full_name" label="Full name" placeholder="Your full name" value={form.full_name} onChange={set('full_name')} error={errors.full_name} autoComplete="name" />
        <Field id="email" type="email" label="Email" placeholder="you@example.com" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" />
        <Field id="password" type="password" label="Password" placeholder="At least 8 characters" value={form.password} onChange={set('password')} error={errors.password} hint="Use letters and numbers." autoComplete="new-password" />
        <Button type="submit" disabled={busy}>{busy ? 'Creating…' : `Create ${form.role} account`}</Button>
        <p className="text-center text-[15px] text-muted">
          Already have an account? <Link to="/login" className="font-bold text-brand hover:underline">Log in</Link>
        </p>
      </form>
    </AuthShell>
  )
}
