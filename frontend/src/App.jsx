
import { useState } from 'react'
import './App.css'
import Login from './Login'
import Dashboard from './Dashboard'
import Register from './Register'
function App() {
  const [selectedRole, setSelectedRole] = useState('Patient')
  const [loggedInRole, setLoggedInRole] = useState(null)
  const [showRegister, setShowRegister] = useState(false)
  const handleLogin = (role) => {
    setLoggedInRole(role)
    setSelectedRole(null)
  }

  const handleLogout = () => {
  localStorage.removeItem('access_token')
  localStorage.removeItem('user_role')
  setLoggedInRole(null)
  setSelectedRole('Patient')
  setShowRegister(false)
}

  return (
    <div className="app">
      {!loggedInRole && !selectedRole && !showRegister && (
  <header className="header">
    <h1>PillSync</h1>
    <p>Your Personal Medication Companion</p>
  </header>
)}

      {loggedInRole ? (
        <Dashboard
          role={loggedInRole}
          onLogout={handleLogout}
        />
      ) : showRegister ? (
  <Register
    onBack={() => setShowRegister(false)}
    onRegistered={() => setShowRegister(false)}
  />
) : selectedRole ? (
        <Login
  role={selectedRole}
  onBack={() => setSelectedRole(null)}
  onLogin={handleLogin}
  onRegister={() => setShowRegister(true)}
/>
      ) : (
        <main className="main">
          <h2>Welcome to PillSync</h2>
          <p>
            Manage your medications, track your doses, and stay on top
            of your health.
          </p>

          <div className="actions">
            <button onClick={() => setSelectedRole('Patient')}>
              Patient Login
            </button>
            <button onClick={() => setSelectedRole('Caregiver')}>
              Caregiver Login
            </button>
            <button onClick={() => setSelectedRole('Admin')}>
              Admin Login
            </button>
            <button onClick={() => setShowRegister(true)}>
              Create New Account / Register
            </button>
          </div>
        </main>
      )}
    </div>
  )
}

export default App
