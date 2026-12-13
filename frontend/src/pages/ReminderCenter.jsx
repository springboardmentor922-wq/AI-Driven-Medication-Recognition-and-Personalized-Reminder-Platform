import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  BellRing,
  Check,
  CheckCircle2,
  Clock3,
  Pill,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'

import api from '../services/api'
import './ReminderCenter.css'

const FILTERS = [
  { id: 'all', label: 'All reminders' },
  { id: 'pending', label: 'Pending' },
  { id: 'snoozed', label: 'Snoozed' },
  { id: 'taken', label: 'Taken' },
  { id: 'missed', label: 'Missed' },
]

const STATUS_LABELS = {
  pending: 'Pending',
  taken: 'Taken',
  missed: 'Missed',
  snoozed: 'Snoozed',
}

function getErrorMessage(error) {
  const detail = error.response?.data?.detail

  if (typeof detail === 'string') {
    return detail
  }

  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg).join(', ')
  }

  return 'Something went wrong. Please try again.'
}

function formatTime(value) {
  if (!value) return 'Time unavailable'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Time unavailable'
  }

  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatDate(value) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable'
  }

  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

function getDateGroup(value) {
  const date = new Date(value)
  const today = new Date()

  if (Number.isNaN(date.getTime())) {
    return 'Other dates'
  }

  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  )

  const startOfDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  )

  const difference = Math.round(
    (startOfDate - startOfToday) / 86400000,
  )

  if (difference === 0) return 'Today'
  if (difference === 1) return 'Tomorrow'

  return formatDate(value)
}

function getMedicationName(reminder, medicationMap) {
  const medication = medicationMap[reminder.medication_id]

  return medication?.name || `Medication #${reminder.medication_id}`
}

function getMedicationDosage(reminder, medicationMap) {
  const medication = medicationMap[reminder.medication_id]

  return medication?.dosage || ''
}

function StatusBadge({ status }) {
  return (
    <span className={`rc-status rc-status-${status}`}>
      <span className="rc-status-dot" />
      {STATUS_LABELS[status] || status}
    </span>
  )
}

function SummaryCard({ icon: Icon, label, value, tone }) {
  return (
    <article className="rc-summary-card">
      <span className={`rc-summary-icon rc-summary-${tone}`}>
        <Icon size={19} />
      </span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </article>
  )
}

function ReminderCard({
  reminder,
  medicationMap,
  busy,
  onTaken,
  onSnooze,
  snoozeMinutes,
}) {
  const medicationName = getMedicationName(reminder, medicationMap)
  const dosage = getMedicationDosage(reminder, medicationMap)

  const canTake = reminder.status !== 'taken'
  const canSnooze = ['pending', 'snoozed'].includes(reminder.status)

  return (
    <article className={`rc-reminder-card rc-card-${reminder.status}`}>
      <div className="rc-time-column">
        <strong>{formatTime(reminder.scheduled_for)}</strong>
        <span>{getDateGroup(reminder.scheduled_for)}</span>
      </div>

      <div className="rc-reminder-main">
        <div className="rc-medication-heading">
          <span className="rc-pill-icon">
            <Pill size={19} />
          </span>

          <div className="rc-medication-copy">
            <strong>{medicationName}</strong>
            <span>{dosage || 'Medication reminder'}</span>
          </div>
        </div>

        <div className="rc-reminder-meta">
          <StatusBadge status={reminder.status} />

          {reminder.snooze_count > 0 && (
            <span className="rc-snooze-count">
              Snoozed {reminder.snooze_count} time
              {reminder.snooze_count === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {reminder.snooze_until && reminder.status === 'snoozed' && (
          <p className="rc-snooze-note">
            <Clock3 size={13} />
            Snoozed until {formatTime(reminder.snooze_until)}
          </p>
        )}
      </div>

      <div className="rc-reminder-actions">
        {canTake && (
          <button
            type="button"
            className="rc-taken-button"
            disabled={busy}
            onClick={() => onTaken(reminder.id)}
          >
            <Check size={15} />
            {busy ? 'Updating...' : 'Mark taken'}
          </button>
        )}

        {canSnooze && (
          <button
            type="button"
            className="rc-snooze-button"
            disabled={busy}
            onClick={() => onSnooze(reminder.id, snoozeMinutes)}
          >
            <Clock3 size={15} />
            Snooze
          </button>
        )}

        {reminder.status === 'taken' && (
          <span className="rc-completed-label">
            <CheckCircle2 size={16} />
            Completed
          </span>
        )}
      </div>
    </article>
  )
}

export default function ReminderCenter() {
  const [reminders, setReminders] = useState([])
  const [medicationMap, setMedicationMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [activeFilter, setActiveFilter] = useState('all')
  const [snoozeMinutes, setSnoozeMinutes] = useState(10)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    async function loadReminderData() {
      setError('')

      try {
        const [reminderResponse, medicationResponse] = await Promise.all([
          api.get('/api/reminders/', {
            params: { limit: 100, offset: 0 },
          }),
          api.get('/api/medications/'),
        ])

        if (!active) return

        const medicationLookup = {}

        medicationResponse.data.forEach((medication) => {
          medicationLookup[medication.id] = medication
        })

        setReminders(reminderResponse.data)
        setMedicationMap(medicationLookup)
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err))
        }
      } finally {
        if (active) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    loadReminderData()

    return () => {
      active = false
    }
  }, [reloadKey])

  const counts = useMemo(() => ({
    total: reminders.length,
    pending: reminders.filter((item) => item.status === 'pending').length,
    snoozed: reminders.filter((item) => item.status === 'snoozed').length,
    taken: reminders.filter((item) => item.status === 'taken').length,
    missed: reminders.filter((item) => item.status === 'missed').length,
  }), [reminders])

  const filteredReminders = useMemo(() => {
    return reminders
      .filter((reminder) => (
        activeFilter === 'all' || reminder.status === activeFilter
      ))
      .sort((first, second) => (
        new Date(first.scheduled_for) - new Date(second.scheduled_for)
      ))
  }, [reminders, activeFilter])

  const todayReminders = filteredReminders.filter(
    (item) => getDateGroup(item.scheduled_for) === 'Today',
  )

  const otherReminders = filteredReminders.filter(
    (item) => getDateGroup(item.scheduled_for) !== 'Today',
  )

  function refreshReminders() {
    setRefreshing(true)
    setReloadKey((previous) => previous + 1)
  }

  async function handleTaken(reminderId) {
    setBusyId(reminderId)
    setActionError('')

    try {
      const response = await api.post(
        `/api/reminders/${reminderId}/taken`,
      )

      setReminders((previous) => previous.map((reminder) => (
        reminder.id === reminderId ? response.data : reminder
      )))
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  async function handleSnooze(reminderId, minutes) {
    setBusyId(reminderId)
    setActionError('')

    try {
      const response = await api.post(
        `/api/reminders/${reminderId}/snooze`,
        { snooze_minutes: minutes },
      )

      setReminders((previous) => previous.map((reminder) => (
        reminder.id === reminderId ? response.data : reminder
      )))
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  function renderReminderList(items) {
    if (items.length === 0) {
      return (
        <div className="rc-empty-inline">
          <CheckCircle2 size={19} />
          <span>No reminders in this section.</span>
        </div>
      )
    }

    return (
      <div className="rc-reminder-list">
        {items.map((reminder) => (
          <ReminderCard
            key={reminder.id}
            reminder={reminder}
            medicationMap={medicationMap}
            busy={busyId === reminder.id}
            onTaken={handleTaken}
            onSnooze={handleSnooze}
            snoozeMinutes={snoozeMinutes}
          />
        ))}
      </div>
    )
  }

  if (loading) {
    return (
      <section className="rc-page">
        <div className="rc-loading">
          <span className="rc-spinner" />
          <strong>Loading your reminders...</strong>
          <p>Connecting to your medication schedule.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="rc-page">
      <div className="rc-heading">
        <div>
          <span className="ps-eyebrow">
            <BellRing size={14} />
            YOUR MEDICATION ROUTINE
          </span>
          <h1>Reminder centre</h1>
          <p>
            Keep track of your medication times and record each dose.
          </p>
        </div>

        <button
          type="button"
          className="rc-refresh-button"
          onClick={refreshReminders}
          disabled={refreshing}
        >
          <RefreshCw size={15} className={refreshing ? 'rc-spin' : ''} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="rc-error" role="alert">
          <AlertCircle size={18} />
          <div>
            <strong>Unable to load reminders</strong>
            <p>{error}</p>
            <button type="button" onClick={refreshReminders}>
              Try again
            </button>
          </div>
        </div>
      )}

      {!error && (
        <>
          <div className="rc-summary-grid">
            <SummaryCard
              icon={Activity}
              label="Total reminders"
              value={counts.total}
              tone="green"
            />
            <SummaryCard
              icon={Clock3}
              label="Pending"
              value={counts.pending}
              tone="amber"
            />
            <SummaryCard
              icon={CheckCircle2}
              label="Taken"
              value={counts.taken}
              tone="blue"
            />
            <SummaryCard
              icon={AlertCircle}
              label="Missed"
              value={counts.missed}
              tone="rose"
            />
          </div>

          <div className="rc-toolbar">
            <div>
              <h2>Your medication timeline</h2>
              <p>Review and update your reminder status.</p>
            </div>

            <label className="rc-snooze-select">
              <span>Default snooze</span>
              <select
                value={snoozeMinutes}
                onChange={(event) => setSnoozeMinutes(Number(event.target.value))}
              >
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </label>
          </div>

          <div className="rc-filter-row" aria-label="Filter reminders">
            {FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                className={`rc-filter ${activeFilter === filter.id ? 'rc-filter-active' : ''}`}
                onClick={() => setActiveFilter(filter.id)}
              >
                {filter.label}
                {filter.id === 'all' && (
                  <span>{counts.total}</span>
                )}
              </button>
            ))}
          </div>

          {actionError && (
            <div className="rc-action-error" role="alert">
              <AlertCircle size={16} />
              {actionError}
            </div>
          )}

          {filteredReminders.length === 0 ? (
            <div className="rc-empty-state">
              <span className="rc-empty-icon">
                <BellRing size={25} />
              </span>
              <h3>No reminders to show</h3>
              <p>
                {activeFilter === 'all'
                  ? 'Your medication reminders will appear here when they are generated.'
                  : `You currently have no ${activeFilter} reminders.`}
              </p>
              {activeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveFilter('all')}
                >
                  View all reminders
                </button>
              )}
            </div>
          ) : (
            <>
              <section className="rc-timeline-section">
                <div className="rc-section-title">
                  <div className="rc-section-icon">
                    <Clock3 size={17} />
                  </div>
                  <div>
                    <h3>Today's timeline</h3>
                    <p>{todayReminders.length} reminder(s) scheduled today</p>
                  </div>
                </div>

                {renderReminderList(todayReminders)}
              </section>

              <section className="rc-timeline-section rc-upcoming-section">
                <div className="rc-section-title">
                  <div className="rc-section-icon rc-upcoming-icon">
                    <RotateCcw size={17} />
                  </div>
                  <div>
                    <h3>Other scheduled reminders</h3>
                    <p>Upcoming and previous reminder entries</p>
                  </div>
                </div>

                {renderReminderList(otherReminders)}
              </section>
            </>
          )}

          <div className="rc-privacy-note">
            <ShieldCheck size={17} />
            <span>
              Reminder actions are saved to your authenticated patient
              account. Your prescribed medication schedule is not changed
              when you snooze a reminder.
            </span>
          </div>
        </>
      )}
    </section>
  )
}
