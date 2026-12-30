import { useEffect, useRef, useState } from 'react'
import { AlarmClock, Check, Clock3, RotateCcw } from 'lucide-react'
import {
  getDueMedicationReminders,
  markMedicationReminderMissed,
  markMedicationReminderTaken,
  snoozeMedicationReminder,
} from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { Panel } from './DashboardComponents.jsx'
import Notice from './Notice.jsx'
import './PatientMedicationReminders.css'

function formatReminderTime(value) {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function PatientMedicationReminders() {
  const { token } = useAuth()
  const [reminders, setReminders] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [busyReminderId, setBusyReminderId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const requestIdRef = useRef(0)

  async function loadReminders() {
    const requestId = ++requestIdRef.current
    try {
      const records = await getDueMedicationReminders(token)
      if (requestId === requestIdRef.current) {
        setReminders(records)
        setError('')
      }
    } catch (requestError) {
      if (requestId === requestIdRef.current) {
        setError(
          requestError.message || 'Unable to load medication reminders.',
        )
      }
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    async function refresh() {
      const requestId = ++requestIdRef.current
      try {
        const records = await getDueMedicationReminders(token)
        if (active && requestId === requestIdRef.current) {
          setReminders(records)
          setError('')
        }
      } catch (requestError) {
        if (active && requestId === requestIdRef.current) {
          setError(
            requestError.message || 'Unable to load medication reminders.',
          )
        }
      } finally {
        if (active && requestId === requestIdRef.current) {
          setIsLoading(false)
        }
      }
    }

    void refresh()
    const handleRemindersChanged = () => void refresh()
    window.addEventListener('pillsync:reminders-changed', handleRemindersChanged)
    const timer = window.setInterval(refresh, 30_000)
    return () => {
      active = false
      requestIdRef.current += 1
      window.removeEventListener('pillsync:reminders-changed', handleRemindersChanged)
      window.clearInterval(timer)
    }
  }, [token])

  async function respond(reminder, action) {
    setBusyReminderId(reminder.id)
    setError('')
    setMessage('')
    try {
      if (action === 'taken') {
        await markMedicationReminderTaken(token, reminder.id)
        setMessage(`${reminder.medicine_name} marked as taken.`)
      } else if (action === 'missed') {
        await markMedicationReminderMissed(token, reminder.id)
        setMessage(`${reminder.medicine_name} marked as missed.`)
      } else {
        await snoozeMedicationReminder(token, reminder.id, 10)
        setMessage(`${reminder.medicine_name} snoozed for 10 minutes.`)
      }
      setReminders((current) =>
        current.filter((item) => item.id !== reminder.id),
      )
      window.dispatchEvent(new Event('pillsync:reminders-changed'))
      await loadReminders()
    } catch (requestError) {
      setError(requestError.message || 'Unable to update this reminder.')
    } finally {
      setBusyReminderId(null)
    }
  }

  return (
    <Panel
      title="Due medication reminders"
      subtitle="Review doses that are ready for a response."
      className="patient-reminders-panel"
      id="reminders"
    >
      {error && <Notice variant="error">{error}</Notice>}
      {message && <Notice variant="success">{message}</Notice>}

      {isLoading ? (
        <p className="reminder-message">Loading due reminders…</p>
      ) : reminders.length === 0 ? (
        <p className="reminder-message">
          No medication reminders are due right now.
        </p>
      ) : (
        <ul className="reminder-list">
          {reminders.map((reminder) => (
            <li className="reminder-card" key={reminder.id}>
              <span className="reminder-icon">
                <AlarmClock size={18} />
              </span>
              <div className="reminder-copy">
                <strong>{reminder.medicine_name}</strong>
                <small>
                  {reminder.dosage_per_dose} · Scheduled for{' '}
                  {formatReminderTime(reminder.scheduled_at)}
                </small>
                {reminder.status === 'snoozed' && reminder.snoozed_until && (
                  <small>
                    Snoozed until {formatReminderTime(reminder.snoozed_until)}
                  </small>
                )}
              </div>
              <div className="reminder-actions">
                <button
                  className="button button-small reminder-taken"
                  type="button"
                  disabled={busyReminderId === reminder.id}
                  onClick={() => respond(reminder, 'taken')}
                >
                  <Check size={14} /> Taken
                </button>
                <button
                  className="text-button"
                  type="button"
                  disabled={busyReminderId === reminder.id}
                  onClick={() => respond(reminder, 'snooze')}
                >
                  <RotateCcw size={14} /> Snooze 10m
                </button>
                <button
                  className="text-button reminder-missed"
                  type="button"
                  disabled={busyReminderId === reminder.id}
                  onClick={() => respond(reminder, 'missed')}
                >
                  <Clock3 size={14} /> Missed
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

export default PatientMedicationReminders
