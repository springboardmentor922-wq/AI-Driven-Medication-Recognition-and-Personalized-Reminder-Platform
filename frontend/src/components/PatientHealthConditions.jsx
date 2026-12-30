import { useEffect, useState } from 'react'
import {
  createPatientHealthCondition,
  deletePatientHealthCondition,
  getPatientHealthConditions,
  updatePatientHealthCondition,
} from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { Panel } from './DashboardComponents.jsx'
import Notice from './Notice.jsx'
import './patient.css'

function notifyHealthConditionsChanged() {
  window.dispatchEvent(new Event('pillsync:health-conditions-changed'))
}

function PatientHealthConditions() {
  const { user, token } = useAuth()
  const [conditions, setConditions] = useState([])
  const [name, setName] = useState('')
  const [details, setDetails] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    getPatientHealthConditions(token, user.id)
      .then((records) => {
        if (active) setConditions(records)
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || 'Unable to load your health conditions.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [token, user.id])

  function resetForm() {
    setName('')
    setDetails('')
    setEditingId(null)
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setIsSaving(true)
    const condition = {
      name: name.trim(),
      details: details.trim() || null,
    }
    try {
      if (editingId) {
        const updated = await updatePatientHealthCondition(
          token,
          user.id,
          editingId,
          condition,
        )
        setConditions((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        )
        notifyHealthConditionsChanged()
        setMessage('Health condition updated.')
      } else {
        const created = await createPatientHealthCondition(
          token,
          user.id,
          condition,
        )
        setConditions((current) => [created, ...current])
        notifyHealthConditionsChanged()
        setMessage('Health condition added.')
      }
      resetForm()
    } catch (requestError) {
      setError(requestError.message || 'Unable to save this health condition.')
    } finally {
      setIsSaving(false)
    }
  }

  function startEditing(condition) {
    setEditingId(condition.id)
    setName(condition.name)
    setDetails(condition.details || '')
    setError('')
    setMessage('')
  }

  async function handleDelete(conditionId) {
    setError('')
    setMessage('')
    try {
      await deletePatientHealthCondition(token, user.id, conditionId)
      setConditions((current) => current.filter((item) => item.id !== conditionId))
      notifyHealthConditionsChanged()
      if (editingId === conditionId) resetForm()
      setMessage('Health condition removed.')
    } catch (requestError) {
      setError(requestError.message || 'Unable to remove this health condition.')
    }
  }

  return (
    <Panel
      title="My health conditions"
      subtitle="Only you can add, update, or remove information in your record."
      className="patient-conditions-panel"
    >
      {error && <Notice variant="error">{error}</Notice>}
      {message && <Notice variant="success">{message}</Notice>}

      <form className="patient-condition-form" onSubmit={handleSave}>
        <label>
          Condition
          <input
            required
            maxLength={150}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="patient-condition-details">
          Details
          <textarea
            maxLength={4000}
            rows={2}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
          />
        </label>
        <div className="patient-condition-actions">
          <button className="button button-small" type="submit" disabled={isSaving}>
            {isSaving
              ? 'Saving…'
              : editingId
                ? 'Save changes'
                : 'Add condition'}
          </button>
          {editingId && (
            <button
              className="text-button"
              type="button"
              onClick={resetForm}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      {isLoading ? (
        <p className="patient-condition-empty">Loading your conditions…</p>
      ) : conditions.length === 0 ? (
        <p className="patient-condition-empty">No health conditions recorded.</p>
      ) : (
        <ul className="patient-condition-list">
          {conditions.map((condition) => (
            <li className="patient-condition-item" key={condition.id}>
              <div>
                <strong>{condition.name}</strong>
                {condition.details && <p>{condition.details}</p>}
              </div>
              <div className="patient-condition-item-actions">
                <button
                  className="text-button"
                  type="button"
                  onClick={() => startEditing(condition)}
                >
                  Edit
                </button>
                <button
                  className="text-button patient-condition-delete"
                  type="button"
                  onClick={() => handleDelete(condition.id)}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

export default PatientHealthConditions
