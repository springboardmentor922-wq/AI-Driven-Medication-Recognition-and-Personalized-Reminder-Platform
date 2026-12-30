import { useEffect, useState } from 'react'
import { useAuth } from '../auth/useAuth.js'
import {
  getMyCaregiverProfile,
  updateMyCaregiverProfile,
} from '../api/client.js'
import { PageHeading, Panel } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import '../components/patient.css'
import './caregiver-profile.css'

const emptyValues = {
  full_name: '',
  email: '',
  phone_number: '',
}

function CaregiverProfilePage() {
  const { user, token, refreshCurrentUser } = useAuth()
  const [values, setValues] = useState(emptyValues)
  const [assignedPatients, setAssignedPatients] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    getMyCaregiverProfile(token)
      .then((profile) => {
        if (active) {
          setValues({
            full_name: profile.full_name,
            email: profile.email,
            phone_number: profile.phone_number || '',
          })
          setAssignedPatients(profile.assigned_patients)
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || 'Unable to load your caregiver profile.')
        }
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

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setIsSaving(true)
    const updates = {
      ...values,
      full_name: values.full_name.trim(),
      email: values.email.trim().toLowerCase(),
      phone_number: values.phone_number || null,
    }
    try {
      const profile = await updateMyCaregiverProfile(token, updates)
      setValues({
        full_name: profile.full_name,
        email: profile.email,
        phone_number: profile.phone_number || '',
      })
      setAssignedPatients(profile.assigned_patients)
      await refreshCurrentUser()
      setMessage('Your caregiver profile was updated.')
    } catch (requestError) {
      setError(requestError.message || 'Unable to update your profile.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <DashboardLayout role="caregiver">
      <PageHeading
        eyebrow="Your account"
        title={`${user.full_name.split(/\s+/)[0]}’s caregiver profile`}
        description="Manage your contact information and review your assigned patients."
      />
      {error && <Notice variant="error">{error}</Notice>}
      {message && <Notice variant="success">{message}</Notice>}

      <Panel title="Caregiver profile" subtitle="Your saved contact information">
        {isLoading ? (
          <p className="patient-condition-empty">Loading your profile…</p>
        ) : (
          <form
            className="patient-condition-form patient-profile-form"
            onSubmit={handleSubmit}
          >
            <label>
              Full name
              <input
                maxLength={100}
                name="full_name"
                required
                value={values.full_name}
                onChange={updateField}
              />
            </label>
            <label>
              Email address
              <input
                maxLength={150}
                name="email"
                required
                type="email"
                value={values.email}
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

      <Panel
        title="Assigned patients"
        subtitle="Patients with assignments to your account are listed."
        className="caregiver-assigned-profile-panel"
      >
        {isLoading ? (
          <p className="patient-condition-empty">Loading assigned patients…</p>
        ) : assignedPatients.length === 0 ? (
          <p className="patient-condition-empty">
            No patient assignments are linked to your account.
          </p>
        ) : (
          <ul className="caregiver-assigned-patients">
            {assignedPatients.map((patient) => (
              <li key={patient.patient_id}>
                <span>
                  <strong>{patient.full_name}</strong>
                  <small>{patient.email}</small>
                </span>
                <span>Caregiver assignment</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </DashboardLayout>
  )
}

export default CaregiverProfilePage
