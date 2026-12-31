import API_BASE_URL from './apiConfig'

import { useState } from 'react'

function Login({ role, onBack, onLogin, onRegister }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })

      const data = await response.json()

      if (!response.ok) {
        alert(data.detail || 'Login failed.')
        return
      }

      const actualRole = data.role?.toLowerCase()

if (!actualRole) {
  alert('Unable to identify your account role.')
  return
}


localStorage.setItem('access_token', data.access_token)
localStorage.setItem('user_role', actualRole)
onLogin(actualRole)
    } catch (error) {
      alert('Login error: ' + error.message)
    }
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <h1 className="login-brand">PillSync</h1>
        <h2>Welcome Back</h2>

        <form onSubmit={handleSubmit}>
          <label>Email Address</label>
          <input
            type="email"
            placeholder="Enter your email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label>Password</label>
          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button type="submit" className="login-button">
            Login
          </button>
        </form>

        {role.toLowerCase() !== 'admin' && (
          <p className="register-link">
            Don't have an account?{' '}
            <button type="button" onClick={onRegister}>
              Register
            </button>
          </p>
        )}

        <button type="button" className="back-button" onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  )
}

export default Login


