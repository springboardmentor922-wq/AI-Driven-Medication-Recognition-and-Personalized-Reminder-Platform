import { useEffect, useRef, useState } from 'react'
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
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './Auth.css'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

export default function LoginPage() {
  const { login, loginWithGoogle, user } = useAuth()
  const navigate = useNavigate()
  const googleButtonRef = useRef(null)
  const googleHandlerRef = useRef(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [selectedRole, setSelectedRole] = useState('patient')

  function redirectUser(authenticatedUser) {
    navigate(
      authenticatedUser.role === 'caregiver' ? '/caregiver' : '/patient',
      { replace: true },
    )
  }

  googleHandlerRef.current = async (response) => {
    if (!response?.credential) {
      setError('Google did not return a credential. Please try again.')
      return
    }

    setError('')
    setGoogleLoading(true)

    try {
      const authenticatedUser = await loginWithGoogle(
        response.credential,
        selectedRole,
      )
      redirectUser(authenticatedUser)
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Google sign-in failed. Please try again.',
      )
    } finally {
      setGoogleLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false

    function initializeGoogle() {
      if (cancelled || !window.google?.accounts?.id || !googleButtonRef.current) return

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => googleHandlerRef.current?.(response),
      })

      googleButtonRef.current.innerHTML = ''
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: 360,
        logo_alignment: 'left',
      })
    }

    if (!GOOGLE_CLIENT_ID) {
      setError('Google sign-in is not configured. Please check the frontend environment.')
      return undefined
    }

    if (window.google?.accounts?.id) {
      initializeGoogle()
    } else {
      let script = document.querySelector('script[data-pillsync-google="true"]')
      if (!script) {
        script = document.createElement('script')
        script.src = 'https://accounts.google.com/gsi/client'
        script.async = true
        script.defer = true
        script.dataset.pillsyncGoogle = 'true'
        document.head.appendChild(script)
      }

      script.addEventListener('load', initializeGoogle)
      script.addEventListener('error', () => {
        if (!cancelled) setError('Could not load Google sign-in. Check your internet connection.')
      })
    }

    return () => {
      cancelled = true
    }
  }, [])

  if (user) {
    return (
      <Navigate
        to={user.role === 'caregiver' ? '/caregiver' : '/patient'}
        replace
      />
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const loggedInUser = await login(email.trim(), password)
      redirectUser(loggedInUser)
    } catch (err) {
      setError(
        err.response?.data?.detail || err.message || 'Unable to sign in. Please try again.',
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
            <Activity size={14} /> A MORE CONNECTED WAY TO CARE
          </div>
          <h1>Your health journey,<br />all in <span>one place.</span></h1>
          <p>
            A thoughtful space to manage your healthcare information,
            stay connected with caregivers and take control of your
            medication journey.
          </p>

          <div className="showcase-features">
            <div><ShieldCheck size={18} /><span>Privacy-focused profiles</span></div>
            <div><HeartPulse size={18} /><span>Connected patient and caregiver experiences</span></div>
            <div><LockKeyhole size={18} /><span>Secure account access</span></div>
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
            <span>WELCOME BACK</span>
            <h2>Sign in to your account</h2>
            <p>Continue with Google or enter your details to access your healthcare workspace.</p>
          </div>

          <div className="google-login-section">
            <p className="google-role-label">Choose your account type for a new PillSync account</p>
            <div className="role-options" role="group" aria-label="New account type">
              <button
                type="button"
                className={`role-option ${selectedRole === 'patient' ? 'selected' : ''}`}
                onClick={() => setSelectedRole('patient')}
                aria-pressed={selectedRole === 'patient'}
              >
                <span><strong>Patient</strong><small>Manage your health</small></span>
                <span className="role-radio" />
              </button>
              <button
                type="button"
                className={`role-option ${selectedRole === 'caregiver' ? 'selected' : ''}`}
                onClick={() => setSelectedRole('caregiver')}
                aria-pressed={selectedRole === 'caregiver'}
              >
                <span><strong>Caregiver</strong><small>Support someone</small></span>
                <span className="role-radio" />
              </button>
            </div>
            <p className="google-role-hint">For existing accounts, your saved PillSync role is used.</p>
            <div className="google-button-wrap">
              <div ref={googleButtonRef} />
            </div>
            {googleLoading && <p className="google-loading-text">Signing in with Google...</p>}
          </div>

          <div className="auth-divider"><span>OR CONTINUE WITH EMAIL</span></div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label htmlFor="login-email">Email address</label>
            <div className="auth-input-wrap">
              <Mail size={18} />
              <input
                id="login-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="auth-password-heading">
              <label htmlFor="login-password">Password</label>
            </div>
            <div className="auth-input-wrap">
              <LockKeyhole size={18} />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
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

            {error && <div className="auth-error" role="alert">{error}</div>}

            <button className="auth-submit" type="submit" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="auth-switch">
            Don't have an account? <Link to="/register">Create account</Link>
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
