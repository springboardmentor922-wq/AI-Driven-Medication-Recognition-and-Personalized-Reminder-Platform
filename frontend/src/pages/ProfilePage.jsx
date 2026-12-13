import { useEffect, useState } from 'react'
import { Save, UserRound, HeartPulse, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import './Profile.css'
const emptyPatient = {
  full_name: '',
  date_of_birth: '',
  gender: '',
  phone: '',
  address: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
}

const emptyCaregiver = {
  full_name: '',
  phone: '',
  relationship_to_patient: '',
}

export default function ProfilePage() {
  const { user } = useAuth()
  const isPatient = user?.role === 'patient'

  const [form, setForm] = useState(
    isPatient ? emptyPatient : emptyCaregiver,
  )
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const endpoint = isPatient
    ? '/api/profiles/patient/me'
    : '/api/profiles/caregiver/me'

  useEffect(() => {
    let active = true

    async function loadProfile() {
      try {
        const response = await api.get(endpoint)

        if (active) {
          setForm({
            ...(isPatient ? emptyPatient : emptyCaregiver),
            ...response.data,
            date_of_birth: response.data.date_of_birth || '',
          })
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.detail || 'Unable to load your profile.',
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [endpoint, isPatient])

  function updateField(event) {
    setForm((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }))
    setMessage('')
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')

    const payload = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [
        key,
        value === '' ? null : value,
      ]),
    )

    try {
      await api.put(endpoint, payload)
      setMessage('Your profile has been updated successfully.')
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Unable to save your profile.',
      )
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="profile-loading">
        <div className="auth-spinner" />
        <p>Loading your profile...</p>
      </div>
    )
  }

  return (
    <div className="profile-page">
      <div className="profile-heading">
        <div>
          <span className="profile-eyebrow">ACCOUNT SETTINGS</span>
          <h1>My profile</h1>
          <p>Manage your personal information and contact details.</p>
        </div>
        <div className="profile-heading-icon">
          {isPatient ? <UserRound size={25} /> : <HeartPulse size={25} />}
        </div>
      </div>

      <div className="profile-account-card">
        <div className="profile-avatar">
          {(form.full_name || user?.email || 'U')
            .charAt(0)
            .toUpperCase()}
        </div>
        <div>
          <strong>{form.full_name || 'Your profile'}</strong>
          <span>{user?.email}</span>
        </div>
        <span className="profile-role">
          {isPatient ? 'Patient' : 'Caregiver'}
        </span>
      </div>

      <form className="profile-form panel" onSubmit={handleSubmit}>
        <div className="profile-section-title">
          <div>
            <h2>Personal information</h2>
            <p>Keep your account details accurate and up to date.</p>
          </div>
          <ShieldCheck size={21} />
        </div>

        <div className="profile-fields">
          <div className="profile-field full-width">
            <label htmlFor="profile-name">Full name</label>
            <input
              id="profile-name"
              name="full_name"
              value={form.full_name || ''}
              onChange={updateField}
              minLength={2}
              maxLength={150}
              required
            />
          </div>

          {isPatient ? (
            <>
              <div className="profile-field">
                <label htmlFor="profile-dob">Date of birth</label>
                <input
                  id="profile-dob"
                  type="date"
                  name="date_of_birth"
                  value={form.date_of_birth || ''}
                  onChange={updateField}
                />
              </div>

              <div className="profile-field">
                <label htmlFor="profile-gender">Gender</label>
                <select
                  id="profile-gender"
                  name="gender"
                  value={form.gender || ''}
                  onChange={updateField}
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
            </>
          ) : (
            <div className="profile-field full-width">
              <label htmlFor="profile-relationship">Relationship to patient</label>
              <input
                id="profile-relationship"
                name="relationship_to_patient"
                placeholder="e.g. Family member"
                value={form.relationship_to_patient || ''}
                onChange={updateField}
                maxLength={100}
              />
            </div>
          )}

          <div className="profile-field full-width">
            <label htmlFor="profile-phone">Phone number</label>
            <input
              id="profile-phone"
              name="phone"
              type="tel"
              value={form.phone || ''}
              onChange={updateField}
              maxLength={20}
            />
          </div>

          {isPatient && (
            <>
              <div className="profile-field full-width">
                <label htmlFor="profile-address">Address</label>
                <textarea
                  id="profile-address"
                  name="address"
                  rows={3}
                  value={form.address || ''}
                  onChange={updateField}
                />
              </div>

              <div className="profile-field full-width">
                <label htmlFor="emergency-name">Emergency contact name</label>
                <input
                  id="emergency-name"
                  name="emergency_contact_name"
                  value={form.emergency_contact_name || ''}
                  onChange={updateField}
                  maxLength={150}
                />
              </div>

              <div className="profile-field full-width">
                <label htmlFor="emergency-phone">Emergency contact phone</label>
                <input
                  id="emergency-phone"
                  name="emergency_contact_phone"
                  type="tel"
                  value={form.emergency_contact_phone || ''}
                  onChange={updateField}
                  maxLength={20}
                />
              </div>
            </>
          )}
        </div>

        {error && <div className="auth-error" role="alert">{error}</div>}
        {message && <div className="profile-success" role="status">{message}</div>}

        <div className="profile-actions">
          <button className="auth-submit profile-save" type="submit" disabled={saving}>
            <Save size={16} />
            {saving ? 'Saving changes...' : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  )
}
