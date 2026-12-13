import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  Eye,
  EyeOff,
  HeartPulse,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './Auth.css'
export default function RegisterPage() {
  const { register, user } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'patient',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (user) {
    return (
      <Navigate
        to={user.role === 'caregiver' ? '/caregiver' : '/patient'}
        replace
      />
    )
  }

  function updateField(event) {
    setForm((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const newUser = await register({
        ...form,
        email: form.email.trim(),
        full_name: form.full_name.trim(),
      })

      navigate(
        newUser.role === 'caregiver' ? '/caregiver' : '/patient',
        { replace: true },
      )
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Unable to create your account. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-showcase">
        <div className="auth-brand">
          <div className="auth-brand-icon"><HeartPulse size={25} /></div>
          <div>
            <strong>PillSync</strong>
            <span>HEALTHCARE, CONNECTED</span>
          </div>
        </div>

        <div className="showcase-content">
          <div className="showcase-tag">
            <Activity size={14} /> START YOUR CARE JOURNEY
          </div>
          <h1>Better care starts<br />with a <span>connection.</span></h1>
          <p>
            Create your PillSync account and bring your healthcare
            information into one thoughtfully connected space.
          </p>

          <div className="showcase-features">
            <div><ShieldCheck size={18} /><span>Your own secure healthcare profile</span></div>
            <div><Users size={18} /><span>Patient and caregiver account options</span></div>
            <div><HeartPulse size={18} /><span>A simpler connected care experience</span></div>
          </div>
        </div>

        <div className="showcase-footer">
          <span>Thoughtfully designed for better care.</span>
          <span>© 2026 PillSync</span>
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-form-wrapper">
          <div className="mobile-auth-brand">
            <div className="auth-brand-icon"><HeartPulse size={23} /></div>
            <strong>PillSync</strong>
          </div>

          <div className="auth-heading">
            <span>GET STARTED</span>
            <h2>Create your account</h2>
            <p>Fill in your details to get started with PillSync.</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label htmlFor="register-name">Full name</label>
            <div className="auth-input-wrap">
              <UserRound size={18} />
              <input
                id="register-name"
                name="full_name"
                type="text"
                placeholder="Enter your full name"
                value={form.full_name}
                onChange={updateField}
                minLength={2}
                maxLength={150}
                autoComplete="name"
                required
              />
            </div>

            <label htmlFor="register-email">Email address</label>
            <div className="auth-input-wrap">
              <Mail size={18} />
              <input
                id="register-email"
                name="email"
                type="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={updateField}
                autoComplete="email"
                required
              />
            </div>

            <label>Account type</label>
            <div className="role-options">
              <button
                type="button"
                className={`role-option ${form.role === 'patient' ? 'selected' : ''}`}
                onClick={() => setForm((previous) => ({ ...previous, role: 'patient' }))}
              >
                <UserRound size={19} />
                <span><strong>Patient</strong><small>Manage my healthcare</small></span>
                <span className="role-radio" />
              </button>

              <button
                type="button"
                className={`role-option ${form.role === 'caregiver' ? 'selected' : ''}`}
                onClick={() => setForm((previous) => ({ ...previous, role: 'caregiver' }))}
              >
                <HeartPulse size={19} />
                <span><strong>Caregiver</strong><small>Support someone's care</small></span>
                <span className="role-radio" />
              </button>
            </div>

            <label htmlFor="register-password">Password</label>
            <div className="auth-input-wrap">
              <LockKeyhole size={18} />
              <input
                id="register-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Create a password"
                value={form.password}
                onChange={updateField}
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <p className="password-hint">Use at least 8 characters for your password.</p>

            {error && <div className="auth-error" role="alert">{error}</div>}

            <button className="auth-submit" type="submit" disabled={submitting}>
              {submitting ? 'Creating account...' : 'Create account'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>

          <div className="auth-security-note">
            <ShieldCheck size={15} />
            Your information is protected by secure authentication.
          </div>
        </div>
      </section>
    </main>
  )
}
