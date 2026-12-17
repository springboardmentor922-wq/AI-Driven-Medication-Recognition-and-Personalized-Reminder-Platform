import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import { sound } from '../utils/sound'
import { 
  X, Check, AlertCircle, Lock, Mail, User, Shield, 
  ArrowRight, Sparkles, CheckCircle2, UserCheck, ShieldCheck, RotateCcw,
  Eye, EyeOff
} from 'lucide-react'

export default function AuthModal({ isOpen, onClose, initialMode = 'login', onAuthSuccess }) {
  const { login, loginWithGoogle, register } = useAuth()
  const [mode, setMode] = useState(initialMode) // 'login' | 'register'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [authStatusText, setAuthStatusText] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [googleClientId, setGoogleClientId] = useState(() => import.meta.env.VITE_GOOGLE_CLIENT_ID || '')
  const googleBtnRef = useRef(null)

  // Form States
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState('PATIENT')

  // Registered Patient state from localStorage
  const [savedPatient, setSavedPatient] = useState(null)

  useEffect(() => {
    try {
      const stored = localStorage.getItem('pillsync_registered_patient')
      if (stored) {
        setSavedPatient(JSON.parse(stored))
      }
    } catch (e) {
      console.warn('Could not read saved patient credentials:', e)
    }
  }, [isOpen, mode])

  useEffect(() => {
    if (!isOpen) return
    if (!googleClientId) {
      api.get('/auth/oauth/config')
        .then((res) => {
          if (res.data?.google_client_id) {
            setGoogleClientId(res.data.google_client_id)
          }
        })
        .catch(() => {})
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || !googleClientId || !googleBtnRef.current) return
    const renderGoogleButton = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (resp) => {
          if (!resp?.credential) return
          setLoading(true)
          setError('')
          try {
            await loginWithGoogle(resp.credential, role)
            sound.playSuccessChime()
            if (onAuthSuccess) onAuthSuccess()
            onClose()
          } catch (err) {
            setError(err.response?.data?.detail || 'Google OAuth2 sign-in failed.')
          } finally {
            setLoading(false)
          }
        },
      })
      googleBtnRef.current.innerHTML = ''
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: '100%',
        text: 'continue_with',
      })
    }

    if (window.google?.accounts?.id) {
      renderGoogleButton()
      return
    }
    const existing = document.getElementById('google-gsi-client')
    if (!existing) {
      const script = document.createElement('script')
      script.id = 'google-gsi-client'
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.onload = renderGoogleButton
      document.body.appendChild(script)
    } else {
      existing.addEventListener('load', renderGoogleButton)
      return () => existing.removeEventListener('load', renderGoogleButton)
    }
  }, [isOpen, googleClientId, role])

  if (!isOpen) return null

  // Clear Form Fields
  const handleClear = () => {
    setEmail('')
    setPassword('')
    setFullName('')
    setError('')
    setAuthStatusText('')
  }

  // Submit Handler
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register({
          email,
          password,
          full_name: fullName,
          role,
        })
        // Always store registered patient's email and password in localStorage
        if (role === 'PATIENT') {
          const patientCreds = {
            email,
            password,
            full_name: fullName,
            role: 'PATIENT',
          }
          localStorage.setItem('pillsync_registered_patient', JSON.stringify(patientCreds))
          setSavedPatient(patientCreds)
        }
      }
      sound.playSuccessChime()
      if (onAuthSuccess) onAuthSuccess()
      onClose()
    } catch (err) {
      console.error('Auth error:', err)
      const detail = err.response?.data?.detail
      if (typeof detail === 'string') {
        setError(detail)
      } else if (Array.isArray(detail)) {
        setError(detail[0]?.msg || 'Validation error')
      } else {
        setError('Authentication failed. Please verify your credentials.')
      }
    } finally {
      setLoading(false)
    }
  }

  // 1-Click Instant Demo Login: Visually shows credentials in fields first, then authenticates
  const handleQuickDemo = (demoEmail, demoPassword, roleLabel = 'Patient') => {
    setError('')
    // 1. Immediately populate input fields and reveal password so details are fully visible
    setEmail(demoEmail)
    setPassword(demoPassword)
    setShowPassword(true)
    setLoading(true)
    setAuthStatusText(`Details loaded. Authenticating as ${roleLabel}...`)

    // 2. Allow user/evaluator to visually see the Gmail and Password populated before completing login
    setTimeout(async () => {
      try {
        await login(demoEmail, demoPassword)
        sound.playSuccessChime()
        if (onAuthSuccess) onAuthSuccess()
        onClose()
      } catch (err) {
        console.error('Demo login error:', err)
        setError(`Failed to log in as ${roleLabel} (${demoEmail}). Please check password.`)
      } finally {
        setLoading(false)
        setAuthStatusText('')
      }
    }, 900)
  }

  const patientEmail = savedPatient?.email || 'anu@gmail.com'
  const patientPassword = savedPatient?.password || 'Password123!'
  const isRegisteredPatient = !!savedPatient?.email

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1437]/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden space-y-0 animate-in fade-in zoom-in-95 duration-200">
        {/* Dark Top Header matching #0B1437 sidebar */}
        <div className="bg-[#0B1437] text-white p-6 relative border-b border-white/10">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-xl hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-2.5 mb-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xl">
              +
            </div>
            <span className="text-xl font-extrabold tracking-tight">PillSync</span>
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              Portal Access
            </span>
          </div>

          <h3 className="text-base font-bold text-white">
            {mode === 'login' ? 'Sign In to Your Dashboard' : 'Create New Account'}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Role-Based Access for Patients, Caregivers, and Administrators
          </p>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 bg-white/10 p-1 rounded-xl mt-4 border border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError('')
              }}
              className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'login'
                  ? 'bg-white text-[#0B1437] shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError('')
              }}
              className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'register'
                  ? 'bg-white text-[#0B1437] shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Register
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4">
          {/* Error Banner */}
          {error && (
            <div className="flex items-center space-x-2 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Legal Name *</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. Suvashini / Dr. Ramesh"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">Email Address *</label>
                <button
                  type="button"
                  onClick={handleClear}
                  className={`text-[11px] font-medium flex items-center space-x-1 transition-colors ${
                    (email || password || fullName)
                      ? 'text-slate-500 hover:text-blue-600 cursor-pointer font-semibold'
                      : 'text-slate-300 hover:text-slate-400 cursor-pointer'
                  }`}
                  title="Clear input fields"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Password *</label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-[11px] font-medium text-slate-400 hover:text-blue-600 flex items-center space-x-1 transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2 rounded-xl border border-slate-200 text-xs focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Account Role *</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:border-blue-500 focus:outline-none font-semibold text-slate-800"
                >
                  <option value="PATIENT">👤 Patient (Personal Medication & Vitals)</option>
                  <option value="CAREGIVER">🩺 Caregiver (Supervise Assigned Patients)</option>
                  <option value="ADMIN">🛡️ Admin (Platform Management & RBAC)</option>
                </select>
              </div>
            )}

            {authStatusText && (
              <div className="flex items-center space-x-2 p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs animate-pulse">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-blue-600" />
                <span className="font-semibold">{authStatusText}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-2xl bg-[#5E81F4] hover:bg-blue-600 text-white font-bold text-xs shadow-md shadow-blue-500/25 transition-all flex items-center justify-center space-x-1.5"
            >
              <span>{loading ? (authStatusText || 'Authenticating...') : mode === 'login' ? 'Sign In to Dashboard →' : 'Create Account & Enter →'}</span>
            </button>

            {/* Google OAuth2 Sign-In */}
            <div className="pt-1">
              {googleClientId ? (
                <div ref={googleBtnRef} className="w-full flex justify-center" />
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setError('Google OAuth2 requires GOOGLE_CLIENT_ID in .env (Google Cloud Console -> OAuth 2.0 Client ID). Use email login or 1-Click Demo below for offline review.')
                  }
                  className="w-full py-2 px-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center space-x-2 transition-colors"
                >
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-slate-100 text-[10px] font-black text-blue-600">G</span>
                  <span>Continue with Google (OAuth2)</span>
                </button>
              )}
            </div>
          </form>

          {/* Quick 1-Click Instant Demo Login (Only in Sign In mode) */}
          {mode === 'login' && (
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span className="flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>1-Click Instant Demo Login (Zero Typing):</span>
                </span>
                {isRegisteredPatient && (
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded-md">
                    Patient Saved
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickDemo(patientEmail, patientPassword, isRegisteredPatient ? 'Registered Patient' : 'Patient')}
                  className="p-2.5 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-left transition-all group hover:scale-[1.02] shadow-xs"
                >
                  <div className="text-[10px] font-extrabold text-blue-700 flex items-center justify-between">
                    <span>👤 Patient</span>
                    {isRegisteredPatient && (
                      <span className="text-[8px] bg-blue-200 text-blue-800 px-1 rounded font-bold">Saved</span>
                    )}
                  </div>
                  <div className="text-[9px] text-blue-600 font-medium truncate" title={patientEmail}>
                    {patientEmail}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickDemo('bob_caregiver@example.com', 'CaregiverPassword123!', 'Caregiver')}
                  className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 text-left transition-all group hover:scale-[1.02] shadow-xs"
                >
                  <div className="text-[10px] font-extrabold text-emerald-700">🩺 Caregiver</div>
                  <div className="text-[9px] text-emerald-600 font-medium truncate">bob_caregiver</div>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickDemo('admin_system@example.com', 'AdminPassword123!', 'Admin')}
                  className="p-2.5 rounded-xl border border-purple-200 bg-purple-50/70 hover:bg-purple-100/80 text-left transition-all group hover:scale-[1.02] shadow-xs"
                >
                  <div className="text-[10px] font-extrabold text-purple-700">🛡️ Admin</div>
                  <div className="text-[9px] text-purple-600 font-medium truncate">admin_system</div>
                </button>
              </div>

              {isRegisteredPatient && patientEmail !== 'anu@gmail.com' && (
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 px-1">
                  <span>Registered: <strong className="text-blue-600">{patientEmail}</strong></span>
                  <button
                    type="button"
                    onClick={() => handleQuickDemo('anu@gmail.com', 'Password123!', 'Default Demo')}
                    className="text-blue-600 hover:text-blue-800 underline font-semibold"
                  >
                    Or use test example (anu@gmail.com)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
