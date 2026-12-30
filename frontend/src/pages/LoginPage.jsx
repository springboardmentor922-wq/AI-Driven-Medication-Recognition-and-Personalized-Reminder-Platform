import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getDashboardPath } from '../auth/dashboardRoutes.js'
import { useAuth } from '../auth/useAuth.js'
import AuthLayout from '../components/AuthLayout.jsx'
import FormField from '../components/FormField.jsx'
import Notice from '../components/Notice.jsx'

function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const registrationMessage = location.state?.message

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') || '').trim().toLowerCase()
    const password = String(formData.get('password') || '')

    try {
      const account = await login({ email, password }, rememberMe)
      const dashboardPath = getDashboardPath(account.role)
      const requestedPath = location.state?.from?.pathname
      const rolePrefix = dashboardPath === '/' ? '' : dashboardPath
      const destination =
        requestedPath && requestedPath.startsWith(rolePrefix)
          ? requestedPath
          : dashboardPath
      navigate(destination, { replace: true })
    } catch (requestError) {
      setError(
        requestError.status === 401
          ? 'Email or password is incorrect. Please try again.'
          : requestError.message || 'Unable to sign in right now.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Sign in to PillSync"
      description="Enter your account details to continue to your care space."
      footer={
        <>
          New to PillSync? <Link to="/register">Create an account</Link>
        </>
      }
    >
      {registrationMessage && <Notice variant="success">{registrationMessage}</Notice>}
      {error && <Notice variant="error">{error}</Notice>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <FormField
          id="email"
          label="Email address"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          maxLength={255}
        />
        <FormField
          id="password"
          label="Password"
          type={showPassword ? 'text' : 'password'}
          placeholder="Enter your password"
          autoComplete="current-password"
          suffix={
            <button
              className="input-suffix"
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          }
        />
        <div className="form-row">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
            />
            Keep me signed in
          </label>
          <button
            className="text-button"
            type="button"
            disabled
            title="Password recovery is not available yet"
          >
            Forgot password?
          </button>
        </div>
        <button className="button auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  )
}

export default LoginPage
