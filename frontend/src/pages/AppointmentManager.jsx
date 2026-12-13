import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Ban,
  Building2,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Edit3,
  History,
  LoaderCircle,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react'

import api from '../services/api'
import './AppointmentManager.css'

const FILTERS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'all', label: 'All appointments' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
]

const EMPTY_FORM = {
  doctor_name: '',
  specialty: '',
  clinic_name: '',
  appointment_datetime: '',
  location: '',
  notes: '',
  status: 'scheduled',
}

function localDateTimeValue(value) {
  if (!value) return ''

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return ''

  const pad = (number) => String(number).padStart(2, '0')

  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  ].join('T')
}

function toISOString(value) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    throw new Error('Please enter a valid appointment date and time.')
  }

  return date.toISOString()
}

function formatDate(value) {
  if (!value) return 'Date unavailable'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Date unavailable'

  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

function formatTime(value) {
  if (!value) return ''

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return ''

  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function getErrorMessage(error) {
  const detail = error?.response?.data?.detail

  if (typeof detail === 'string') return detail

  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg).join(', ')
  }

  return error?.message || 'Something went wrong. Please try again.'
}

function isFutureAppointment(appointment) {
  return (
    appointment.status === 'scheduled' &&
    new Date(appointment.appointment_datetime).getTime() >= Date.now()
  )
}

function StatusBadge({ status }) {
  const labels = {
    scheduled: 'Scheduled',
    completed: 'Completed',
    cancelled: 'Cancelled',
  }

  return (
    <span className={`am-status am-status-${status}`}>
      <span />
      {labels[status] || status}
    </span>
  )
}

function StatCard({ icon: Icon, label, value, description, tone }) {
  return (
    <article className="am-stat-card">
      <div className={`am-stat-icon am-tone-${tone}`}>
        <Icon size={19} />
      </div>
      <div className="am-stat-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{description}</small>
      </div>
    </article>
  )
}

function AppointmentCard({ appointment, onEdit, onCancel }) {
  const canCancel = appointment.status === 'scheduled'
  const canEdit = appointment.status !== 'cancelled'

  return (
    <article className="am-card">
      <div className="am-card-top">
        <div className="am-doctor-icon">
          <Stethoscope size={20} />
        </div>
        <StatusBadge status={appointment.status} />
      </div>

      <h3>{appointment.doctor_name}</h3>
      <p className="am-specialty">
        {appointment.specialty || 'Healthcare professional'}
      </p>

      <div className="am-date-panel">
        <div className="am-date-icon">
          <CalendarDays size={18} />
        </div>
        <div>
          <strong>{formatDate(appointment.appointment_datetime)}</strong>
          <span>
            <Clock3 size={13} />
            {formatTime(appointment.appointment_datetime)}
          </span>
        </div>
      </div>

      <div className="am-card-details">
        <div>
          <Building2 size={15} />
          <span>{appointment.clinic_name}</span>
        </div>

        {appointment.location && (
          <div>
            <MapPin size={15} />
            <span>{appointment.location}</span>
          </div>
        )}
      </div>

      {appointment.notes && (
        <div className="am-card-notes">
          <span>NOTES & PREPARATION</span>
          <p>{appointment.notes}</p>
        </div>
      )}

      {(canEdit || canCancel) && (
        <div className="am-card-actions">
          {canEdit && (
            <button type="button" onClick={() => onEdit(appointment)}>
              <Edit3 size={14} />
              Edit
            </button>
          )}

          {canCancel && (
            <button
              type="button"
              className="am-cancel-action"
              onClick={() => onCancel(appointment)}
            >
              <Ban size={14} />
              Cancel appointment
            </button>
          )}
        </div>
      )}
    </article>
  )
}

export default function AppointmentManager() {
  const [appointments, setAppointments] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState('upcoming')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingAppointment, setEditingAppointment] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const loadAppointments = useCallback(async (showRefresh = false) => {
    if (showRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    setError('')

    try {
      const response = await api.get('/api/appointments/')
      setAppointments(Array.isArray(response.data) ? response.data : [])
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadAppointments()
    })
    return () => { active = false }
  }, [loadAppointments])

  const sortedAppointments = useMemo(() => {
    return [...appointments].sort(
      (a, b) =>
        new Date(a.appointment_datetime).getTime() -
        new Date(b.appointment_datetime).getTime()
    )
  }, [appointments])

  const upcomingCount = appointments.filter(isFutureAppointment).length
  const completedCount = appointments.filter(
    (item) => item.status === 'completed'
  ).length
  const cancelledCount = appointments.filter(
    (item) => item.status === 'cancelled'
  ).length

  const nextAppointment = sortedAppointments.find(isFutureAppointment)

  const visibleAppointments = useMemo(() => {
    const term = search.trim().toLowerCase()

    return sortedAppointments.filter((appointment) => {
      if (activeFilter === 'upcoming' && !isFutureAppointment(appointment)) {
        return false
      }

      if (
        activeFilter === 'completed' &&
        appointment.status !== 'completed'
      ) {
        return false
      }

      if (
        activeFilter === 'cancelled' &&
        appointment.status !== 'cancelled'
      ) {
        return false
      }

      if (!term) return true

      const searchable = [
        appointment.doctor_name,
        appointment.specialty,
        appointment.clinic_name,
        appointment.location,
        appointment.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return searchable.includes(term)
    })
  }, [sortedAppointments, activeFilter, search])

  function openCreateModal() {
    setEditingAppointment(null)
    setForm(EMPTY_FORM)
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(appointment) {
    setEditingAppointment(appointment)
    setForm({
      doctor_name: appointment.doctor_name || '',
      specialty: appointment.specialty || '',
      clinic_name: appointment.clinic_name || '',
      appointment_datetime: localDateTimeValue(
        appointment.appointment_datetime
      ),
      location: appointment.location || '',
      notes: appointment.notes || '',
      status: appointment.status || 'scheduled',
    })
    setFormError('')
    setModalOpen(true)
  }

  function closeModal() {
    if (saving) return

    setModalOpen(false)
    setEditingAppointment(null)
    setFormError('')
  }

  function updateField(event) {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    if (!form.doctor_name.trim() || !form.clinic_name.trim()) {
      setFormError('Doctor name and clinic name are required.')
      return
    }

    if (!form.appointment_datetime) {
      setFormError('Please select an appointment date and time.')
      return
    }

    let appointmentDate

    try {
      appointmentDate = toISOString(form.appointment_datetime)
    } catch (validationError) {
      setFormError(validationError.message)
      return
    }

    const payload = {
      doctor_name: form.doctor_name.trim(),
      specialty: form.specialty.trim() || null,
      clinic_name: form.clinic_name.trim(),
      appointment_datetime: appointmentDate,
      location: form.location.trim() || null,
      notes: form.notes.trim() || null,
    }

    if (editingAppointment) {
      payload.status = form.status
    }

    setSaving(true)

    try {
      if (editingAppointment) {
        await api.put(
          `/api/appointments/${editingAppointment.id}`,
          payload
        )
      } else {
        await api.post('/api/appointments/', payload)
      }

      setModalOpen(false)
      setEditingAppointment(null)
      await loadAppointments(true)
    } catch (requestError) {
      setFormError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function handleCancel(appointment) {
    const confirmed = window.confirm(
      `Cancel the appointment with ${appointment.doctor_name} at ${appointment.clinic_name}?`
    )

    if (!confirmed) return

    setError('')

    try {
      await api.post(
        `/api/appointments/${appointment.id}/cancel`
      )
      await loadAppointments(true)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone

  return (
    <section className="am-page">
      <header className="am-heading">
        <div>
          <span className="am-kicker">
            <CalendarCheck size={14} />
            YOUR HEALTH, WELL ORGANIZED
          </span>
          <h1>Appointments</h1>
          <p>
            Keep your healthcare visits organized in one place.
          </p>
        </div>

        <button
          type="button"
          className="am-btn am-primary"
          onClick={openCreateModal}
        >
          <Plus size={17} />
          Add appointment
        </button>
      </header>

      <section className="am-welcome">
        <div className="am-welcome-copy">
          <span>YOUR CARE JOURNEY</span>
          <h2>Every visit, in sync.</h2>
          <p>
            Keep track of doctor visits, clinic details and preparation
            notes without losing sight of what's next.
          </p>
        </div>

        <div className="am-welcome-art">
          <div className="am-art-circle am-art-circle-one" />
          <div className="am-art-circle am-art-circle-two" />
          <div className="am-art-icon">
            <CalendarCheck size={43} strokeWidth={1.6} />
          </div>
          <span className="am-art-tag">
            <CheckCircle2 size={13} />
            CARE IN SYNC
          </span>
        </div>
      </section>

      <section className="am-stats">
        <StatCard
          icon={CalendarDays}
          label="Upcoming visits"
          value={upcomingCount}
          description="Scheduled in the future"
          tone="green"
        />
        <StatCard
          icon={CheckCircle2}
          label="Completed"
          value={completedCount}
          description="Visits marked completed"
          tone="blue"
        />
        <StatCard
          icon={History}
          label="Cancelled"
          value={cancelledCount}
          description="Cancelled appointments"
          tone="peach"
        />
      </section>

      {nextAppointment && (
        <section className="am-next">
          <div className="am-next-icon">
            <CalendarCheck size={21} />
          </div>
          <div className="am-next-copy">
            <span>NEXT APPOINTMENT</span>
            <strong>{nextAppointment.doctor_name}</strong>
            <small>
              {formatDate(nextAppointment.appointment_datetime)}
              {' · '}
              {formatTime(nextAppointment.appointment_datetime)}
              {' · '}
              {nextAppointment.clinic_name}
            </small>
          </div>
          <button
            type="button"
            onClick={() => openEditModal(nextAppointment)}
          >
            View details
          </button>
        </section>
      )}

      {error && (
        <div className="am-alert" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadAppointments(true)}
            aria-label="Retry loading appointments"
          >
            Retry
          </button>
        </div>
      )}

      <section className="am-list-section">
        <div className="am-list-heading">
          <div>
            <h2>Your appointments</h2>
            <p>Review and manage your healthcare visits.</p>
          </div>

          <button
            type="button"
            className="am-refresh"
            onClick={() => loadAppointments(true)}
            disabled={refreshing}
          >
            <RefreshCw
              size={14}
              className={refreshing ? 'am-spin' : ''}
            />
            Refresh
          </button>
        </div>

        <div className="am-toolbar">
          <label className="am-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search doctor, clinic or specialty..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="am-tabs" role="tablist" aria-label="Appointment filters">
          {FILTERS.map((filter) => (
            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === filter.id}
              className={activeFilter === filter.id ? 'active' : ''}
              key={filter.id}
              onClick={() => setActiveFilter(filter.id)}
            >
              {filter.label}
              {filter.id === 'upcoming' && (
                <span>{upcomingCount}</span>
              )}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="am-state">
            <LoaderCircle size={28} className="am-spin" />
            <strong>Loading appointments</strong>
            <p>Your appointment list is being prepared.</p>
          </div>
        ) : visibleAppointments.length > 0 ? (
          <div className="am-grid">
            {visibleAppointments.map((appointment) => (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
                onEdit={openEditModal}
                onCancel={handleCancel}
              />
            ))}
          </div>
        ) : (
          <div className="am-state">
            <div className="am-state-icon">
              <CalendarDays size={25} />
            </div>
            <strong>
              {search
                ? 'No matching appointments'
                : activeFilter === 'upcoming'
                  ? 'No upcoming appointments yet'
                  : `No ${activeFilter === 'all' ? '' : activeFilter + ' '}appointments`}
            </strong>
            <p>
              {search
                ? 'Try another doctor, clinic or specialty.'
                : activeFilter === 'upcoming'
                  ? 'Add your next healthcare visit to keep everything organized.'
                  : 'Appointments in this category will appear here.'}
            </p>
            {!search && activeFilter === 'upcoming' && (
              <button
                type="button"
                className="am-btn am-primary"
                onClick={openCreateModal}
              >
                <Plus size={16} />
                Add your first appointment
              </button>
            )}
          </div>
        )}
      </section>

      <footer className="am-footer">
        <CheckCircle2 size={15} />
        <span>
          Appointment tracking is private to your patient account.
          Your medication schedules and reminders remain independent.
        </span>
      </footer>

      {modalOpen && (
        <div
          className="am-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal()
          }}
        >
          <section
            className="am-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="am-dialog-title"
          >
            <div className="am-dialog-head">
              <div>
                <span className="am-kicker">
                  <CalendarDays size={13} />
                  APPOINTMENT DETAILS
                </span>
                <h2 id="am-dialog-title">
                  {editingAppointment
                    ? 'Update appointment'
                    : 'Add an appointment'}
                </h2>
                <p>
                  Enter the details of your healthcare visit.
                </p>
              </div>

              <button
                type="button"
                className="am-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close appointment form"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="am-form-grid">
                <label className="am-field">
                  Doctor name *
                  <span className="am-input-wrap">
                    <UserRound size={15} />
                    <input
                      name="doctor_name"
                      value={form.doctor_name}
                      onChange={updateField}
                      placeholder="e.g. Dr. Ananya Rao"
                      maxLength={150}
                      required
                    />
                  </span>
                </label>

                <label className="am-field">
                  Specialty
                  <span className="am-input-wrap">
                    <Stethoscope size={15} />
                    <input
                      name="specialty"
                      value={form.specialty}
                      onChange={updateField}
                      placeholder="e.g. Cardiologist"
                      maxLength={120}
                    />
                  </span>
                </label>

                <label className="am-field am-field-wide">
                  Clinic / Hospital *
                  <span className="am-input-wrap">
                    <Building2 size={15} />
                    <input
                      name="clinic_name"
                      value={form.clinic_name}
                      onChange={updateField}
                      placeholder="Enter clinic or hospital name"
                      maxLength={200}
                      required
                    />
                  </span>
                </label>

                <label className="am-field am-field-wide">
                  Appointment date and time *
                  <span className="am-input-wrap">
                    <CalendarDays size={15} />
                    <input
                      type="datetime-local"
                      name="appointment_datetime"
                      value={form.appointment_datetime}
                      onChange={updateField}
                      required
                    />
                  </span>
                  <small>
                    Displayed in your local timezone: {timezone}
                  </small>
                </label>

                <label className="am-field am-field-wide">
                  Clinic address / Location
                  <span className="am-input-wrap">
                    <MapPin size={15} />
                    <input
                      name="location"
                      value={form.location}
                      onChange={updateField}
                      placeholder="Enter the clinic address"
                    />
                  </span>
                </label>

                <label className="am-field am-field-wide">
                  Notes and preparation instructions
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={updateField}
                    rows={4}
                    placeholder="Things to bring, reports to carry, or instructions from your doctor..."
                  />
                </label>

                {editingAppointment && (
                  <label className="am-field am-field-wide">
                    Appointment status
                    <select
                      name="status"
                      value={form.status}
                      onChange={updateField}
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="completed">Completed</option>
                    </select>
                    <small>
                      Use the Cancel appointment action to cancel a visit.
                    </small>
                  </label>
                )}
              </div>

              {formError && (
                <div className="am-form-error" role="alert">
                  <AlertCircle size={15} />
                  {formError}
                </div>
              )}

              <div className="am-form-actions">
                <button
                  type="button"
                  className="am-btn am-secondary"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Close
                </button>

                <button
                  type="submit"
                  className="am-btn am-primary"
                  disabled={saving}
                >
                  {saving ? (
                    <LoaderCircle size={16} className="am-spin" />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  {saving
                    ? 'Saving...'
                    : editingAppointment
                      ? 'Save changes'
                      : 'Create appointment'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}
