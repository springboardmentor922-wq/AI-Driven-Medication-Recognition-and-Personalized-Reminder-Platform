import { useEffect, useState } from 'react'
import { useAuth } from '../auth/useAuth.js'
import { getMyPatientProfile, updateMyPatientProfile } from '../api/client.js'
import { PageHeading, Panel } from '../components/DashboardComponents.jsx'
import { Link } from 'react-router-dom'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import '../components/patient.css'
import FcmDeviceRegistration from '../components/FcmDeviceRegistration.jsx'

const emptyProfile = {
  date_of_birth: '',
  phone_number: '',
}

function PatientProfilePage() {
  const { user, token, refreshCurrentUser } = useAuth()
  const [values, setValues] = useState(emptyProfile)
  const [identity, setIdentity] = useState({ full_name: '', email: '' })
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    getMyPatientProfile(token)
      .then((profile) => {
        if (active) {
          setIdentity({
            full_name: profile.full_name,
            email: profile.email,
          })
          setValues({
            date_of_birth: profile.date_of_birth || '',
            phone_number: profile.phone_number || '',
          })
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Unable to load your profile.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [token])

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  function updateIdentity(event) {
    setIdentity((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setIsSaving(true)
    const updates = {
      ...identity,
      ...Object.fromEntries(
        Object.entries(values).map(([field, value]) => [field, value || null]),
      ),
    }
    try {
      const profile = await updateMyPatientProfile(token, updates)
      setValues({
        date_of_birth: profile.date_of_birth || '',
        phone_number: profile.phone_number || '',
      })
      setIdentity({
        full_name: profile.full_name,
        email: profile.email,
      })
      await refreshCurrentUser()
      setMessage('Your patient profile was updated.')
    } catch (requestError) {
      setError(requestError.message || 'Unable to update your profile.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <DashboardLayout role="patient">
      <PageHeading
        eyebrow="Your account"
        title={`${user.full_name.split(/\s+/)[0]}’s profile`}
        description="Review and update profile information stored for your account."
      />
      {error && <Notice variant="error">{error}</Notice>}
      {message && <Notice variant="success">{message}</Notice>}
      <Panel title="Patient profile" subtitle={`${user.full_name} · ${user.email}`}>
        {isLoading ? (
          <p className="patient-condition-empty">Loading your profile…</p>
        ) : (
          <form className="patient-condition-form patient-profile-form" onSubmit={handleSubmit}>
            <label>
              Full name
              <input
                maxLength={100}
                name="full_name"
                required
                value={identity.full_name}
                onChange={updateIdentity}
              />
            </label>
            <label>
              Email address
              <input
                maxLength={150}
                name="email"
                required
                type="email"
                value={identity.email}
                onChange={updateIdentity}
              />
            </label>
            <label>
              Date of birth
              <input
                type="date"
                name="date_of_birth"
                value={values.date_of_birth}
                onChange={updateField}
              />
            </label>
            <label>
              Contact number
              <input
                maxLength={20}
                name="phone_number"
                value={values.phone_number}
                onChange={updateField}
              />
            </label>
            <div className="patient-condition-actions">
              <button className="button button-small" type="submit" disabled={isSaving}>
                {isSaving ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        )}
      </Panel>
      <Panel title="Health conditions" subtitle="Health conditions linked to your medication records.">
        <p>Manage the conditions saved for your patient account.</p>
        <Link className="button button-secondary" to="/patient/conditions">Manage health conditions</Link>
      </Panel>
      <Panel title="Notifications & settings" subtitle="Manage how PillSync reaches you on this device.">
        <FcmDeviceRegistration />
      </Panel>
    </DashboardLayout>
  )
}

export default PatientProfilePage
