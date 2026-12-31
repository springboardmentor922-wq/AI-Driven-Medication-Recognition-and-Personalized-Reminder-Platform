import API_BASE_URL from './apiConfig'

import { useState } from 'react'

function Register({ onBack, onRegistered }) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [role, setRole] = useState('Patient')

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (password !== confirmPassword) {
      alert('Passwords do not match.')
      return
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/register`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            full_name: fullName,
            email,
            password,
            role,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        alert(data.detail || 'Registration failed.')
        return
      }

      alert('Account created successfully! Please log in.')
      onRegistered()
    } catch (error) {
      alert('Registration error: ' + error.message)
    }
  }

  return (
    <div className="login-container">
      <button className="back-button" onClick={onBack}>
        ← Back
      </button>

      <div className="login-card">
        <h2>Create Your Account</h2>

        <form onSubmit={handleSubmit}>
          <label>Full Name</label>
          <input
            type="text"
            placeholder="Enter your full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />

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
            minLength={8}
            required
          />

          <label>Confirm Password</label>
          <input
            type="password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />

          <label>Account Type</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="Patient">Patient</option>
            <option value="Caregiver">Caregiver</option>
          </select>

          <button type="submit" className="login-button">
            Create Account
          </button>
        </form>

        <p>
          Already have an account?{' '}
          <button type="button" onClick={onBack}>
            Login
          </button>
        </p>
      </div>
    </div>
  )
}

export default Register
