import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  HeartPulse,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  UserRound,
  HeartHandshake,
  Shield,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './PortalLoginPage.css'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

const roleConfig = {
  patient: {
    title: 'Patient sign in',
    subtitle: 'Your health journey, all in one place.',
    eyebrow: 'PATIENT PORTAL',
    icon: UserRound,
    heading: 'Your care,',
    accent: 'your way.',
    description: 'Stay on top of your medication routine and personal health journey.',
    theme: 'patient',
  },
  caregiver: {
    title: 'Caregiver sign in',
    subtitle: 'A little support makes a big difference.',
    eyebrow: 'CAREGIVER PORTAL',
    icon: HeartHandshake,
    heading: 'Care that',
    accent: 'connects us.',
    description: 'Sign in to your caregiver workspace and stay connected to those you support.',
    theme: 'caregiver',
  },
  admin: {
    title: 'Administrator sign in',
    subtitle: 'Authorized access to platform administration.',
    eyebrow: 'ADMINISTRATOR PORTAL',
    icon: Shield,
    heading: 'Secure access,',
    accent: 'trusted control.',
    description: 'This portal is restricted to authorized PillSync administrators.',
    theme: 'admin',
  },
}

export default function PortalLoginPage() {
  const { role } = useParams()
  const config = roleConfig[role]
  const { login, loginWithGoogle, user } = useAuth()
  const navigate = useNavigate()

  const googleButtonRef = useRef(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (role === 'admin') return undefined

    let cancelled = false
    let script = document.querySelector('script[data-pillsync-google="true"]')

    const initializeGoogle = () => {
      if (cancelled || !googleButtonRef.current) return

      if (!GOOGLE_CLIENT_ID) {
        setError('Google sign-in is not configured. Please use email and password.')
        return
      }

      if (!window.google?.accounts?.id) {
        setError('Google sign-in could not be loaded. Please refresh or use email and password.')
        return
      }

      try {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: async (response) => {
            if (cancelled) return

            if (!response?.credential) {
              setError('Google did not return a valid sign-in credential.')
              return
            }

            setError('')
            setSubmitting(true)

            try {
              const account = await loginWithGoogle(response.credential, role)

              if (cancelled) return

              const destination =
                account.role === 'admin'
                  ? '/admin'
                  : account.role === 'caregiver'
                    ? '/caregiver'
                    : '/patient'

              navigate(destination, { replace: true })
            } catch (err) {
              if (!cancelled) {
                setError(
                  err.response?.data?.detail ||
                  'Google sign-in failed. Please try again or use email and password.'
                )
              }
            } finally {
              if (!cancelled) setSubmitting(false)
            }
          },
        })

        if (googleButtonRef.current) {
          googleButtonRef.current.innerHTML = ''

          window.google.accounts.id.renderButton(googleButtonRef.current, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: Math.min(360, googleButtonRef.current.clientWidth || 360),
          })
        }
      } catch (err) {
        if (!cancelled) {
          setError('Unable to initialize Google sign-in. Please use email and password.')
        }
      }
    }

    if (window.google?.accounts?.id) {
      initializeGoogle()
    } else {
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
        if (!cancelled) {
          setError('Google sign-in could not be loaded. Please check your connection.')
        }
      }, { once: true })
    }

    return () => {
      cancelled = true
      if (script) script.removeEventListener('load', initializeGoogle)
    }
  }, [role, loginWithGoogle, navigate])

  if (!config) return <Navigate to="/login" replace />

  if (user) {
    const destination =
      user.role === 'admin'
        ? '/admin'
        : user.role === 'caregiver'
          ? '/caregiver'
          : '/patient'

    return <Navigate to={destination} replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const account = await login(email.trim(), password, role)

      const destination =
        account.role === 'admin'
          ? '/admin'
          : account.role === 'caregiver'
            ? '/caregiver'
            : '/patient'

      navigate(destination, { replace: true })
    } catch (err) {
      setError(
        err.code === 'PILLSYNC_ROLE_MISMATCH'
          ? err.message
          : err.response?.data?.detail || 'Unable to sign in. Check your details and try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const Icon = config.icon

  return (
    <main className={`role-login-page role-${config.theme}`}>
      <section className="role-login-showcase">
        <Link to="/login" className="role-login-brand">
          <span><HeartPulse size={23} /></span>
          <strong>PillSync</strong>
        </Link>

        <div className="role-login-message">
          <span className="role-login-eyebrow">
            <Icon size={15} /> {config.eyebrow}
          </span>
          <h1>{config.heading}<br /><em>{config.accent}</em></h1>
          <p>{config.description}</p>
          <div className="role-login-trust">
            <ShieldCheck size={17} /> Private, secure and role-based access
          </div>
        </div>

        <div className="role-login-footer">Thoughtful care. Better connected.</div>
        <div className="role-login-orbit orbit-one" />
        <div className="role-login-orbit orbit-two" />
      </section>

      <section className="role-login-form-side">
        <div className="role-login-form">
          <Link to="/login" className="role-login-back">← All portals</Link>
          <span className="role-login-mobile-brand"><HeartPulse size={20} /> PillSync</span>
          <span className="role-login-form-kicker">{config.eyebrow}</span>
          <h2>{config.title}</h2>
          <p className="role-login-subtitle">{config.subtitle}</p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="portal-email">Email address</label>
            <div className="role-login-input">
              <Mail size={18} />
              <input
                id="portal-email"
                type="email"
                autoComplete="username"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <label htmlFor="portal-password">Password</label>
            <div className="role-login-input">
              <LockKeyhole size={18} />
              <input
                id="portal-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="role-login-eye"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {error && <div className="role-login-error" role="alert">{error}</div>}

            <button className="role-login-submit" type="submit" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in securely'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>

          {role !== 'admin' && (
            <>
              <div className="role-login-divider">
                <span>OR CONTINUE WITH</span>
              </div>

              <div className="role-login-google">
                <div ref={googleButtonRef} className="google-button-mount" />
              </div>

              <p className="role-login-register">
                New to PillSync? <Link to="/register">Create an account</Link>
              </p>
            </>
          )}

          {role === 'admin' && (
            <p className="role-login-register role-login-admin-note">
              Administrator access is provisioned by the platform owner.
            </p>
          )}

          <div className="role-login-security">
            <ShieldCheck size={15} /> Your account is protected by secure authentication.
          </div>
        </div>
      </section>
    </main>
  )
}
