import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import AuthLayout from '../components/AuthLayout.jsx'
import FormField from '../components/FormField.jsx'
import Notice from '../components/Notice.jsx'

function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [role, setRole] = useState('patient')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { register } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    if (new TextEncoder().encode(password).length > 72) {
      setError('Password must be 72 bytes or fewer when encoded as UTF-8.')
      return
    }

    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }

    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const fullName = String(formData.get('full_name') || '').trim()
    const email = String(formData.get('email') || '').trim().toLowerCase()

    try {
      await register({ fullName, email, password, role })
      navigate('/login', {
        replace: true,
        state: { message: 'Your account is ready. Sign in to continue.' },
      })
    } catch (requestError) {
      setError(requestError.message || 'Unable to create your account.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      eyebrow="Get started"
      title="Create your account"
      description="A few details are all you need to set up your PillSync space."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      {error && <Notice variant="error">{error}</Notice>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <FormField
          id="full_name"
          label="Full name"
          placeholder="Your name"
          autoComplete="name"
          maxLength={100}
        />
        <FormField
          id="email"
          label="Email address"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          maxLength={150}
        />
        <div className="form-field">
          <label htmlFor="role">I&apos;m joining as</label>
          <select
            id="role"
            name="role"
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            <option value="patient">Patient</option>
            <option value="caregiver">Caregiver</option>
          </select>
        </div>
        <FormField
          id="password"
          label="Create a password"
          type={showPassword ? 'text' : 'password'}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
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
        <FormField
          id="confirm_password"
          label="Confirm password"
          type={showConfirmPassword ? 'text' : 'password'}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          error={
            confirmPassword && password !== confirmPassword
              ? 'The passwords do not match.'
              : undefined
          }
          suffix={
            <button
              className="input-suffix"
              type="button"
              onClick={() => setShowConfirmPassword((visible) => !visible)}
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
            >
              {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          }
        />
        <label className="checkbox-label">
          <input type="checkbox" required />
          I agree to the terms of service and privacy policy.
        </label>
        <button className="button auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  )
}

export default RegisterPage
