import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  History,
  Pill,
  Plus,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getDueMedicationReminders,
  getMyMedicationHistory,
  getMyMedicationAnalytics,
  getMyMedicationSchedules,
  getMyMedicines,
  getPatientHealthConditions,
  markMedicationReminderMissed,
  markMedicationReminderTaken,
  snoozeMedicationReminder,
} from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { MetricCard, Panel } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import GoogleCalendarConnection from '../components/GoogleCalendarConnection.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'

const EMPTY_LIST = []

function formatDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getToday() {
  return new Date()
}

function formatDateLabel(date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatClock(value) {
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number)
  const hour = hours % 12 || 12
  return `${hour}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
}

function formatLocalClock(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function getOccurrenceKey(scheduleId, date, time) {
  return `${scheduleId}|${date}|${time.slice(0, 5)}`
}

function getTimestampKey(scheduleId, value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return getOccurrenceKey(scheduleId, formatDateKey(date), formatLocalClock(date))
}

function buildDoseRows(date, medicines, schedules, history, dueReminders, conditions) {
  const selectedDate = formatDateKey(date)
  const weekday = new Intl.DateTimeFormat('en', { weekday: 'long' })
    .format(date)
    .toLowerCase()
  const medicineById = new Map(medicines.map((medicine) => [medicine.id, medicine]))
  const conditionById = new Map(conditions.map((condition) => [condition.id, condition]))
  const historyByKey = new Map(
    history.map((entry) => [
      getTimestampKey(entry.schedule_id, entry.scheduled_at),
      entry,
    ]),
  )
  const reminderByKey = new Map(
    dueReminders.map((reminder) => [
      getTimestampKey(reminder.schedule_id, reminder.scheduled_at),
      reminder,
    ]),
  )

  return schedules
    .filter((schedule) => {
      const medicine = medicineById.get(schedule.medicine_id)
      return (
        schedule.is_active &&
        medicine?.is_active &&
        schedule.start_date <= selectedDate &&
        (!schedule.end_date || schedule.end_date >= selectedDate) &&
        (schedule.repeat_type === 'daily' ||
          schedule.repeat_days.includes(weekday))
      )
    })
    .flatMap((schedule) => {
      const medicine = medicineById.get(schedule.medicine_id)
      return schedule.scheduled_times.map((scheduledTime) => {
        const time = scheduledTime.slice(0, 5)
        const key = getOccurrenceKey(schedule.id, selectedDate, time)
        const historyEntry = historyByKey.get(key)
        const reminder = reminderByKey.get(key)
        const status =
          historyEntry?.status ||
          (reminder?.status === 'taken' || reminder?.status === 'missed'
            ? reminder.status
            : 'pending')
        const condition = medicine?.health_condition
          ? conditionById.get(medicine.health_condition)
          : null

        return {
          id: key,
          medicine,
          conditionName: condition?.name || 'No linked condition',
          scheduledTime: time,
          status,
          reminder,
          historyEntry,
        }
      })
    })
    .sort((first, second) =>
      first.scheduledTime.localeCompare(second.scheduledTime),
    )
}

function PatientDashboardPage() {
  const { user, token } = useAuth()
  const [selectedDate, setSelectedDate] = useState(() => new Date())
  const [todayDate, setTodayDate] = useState(getToday)
  const [dashboardData, setDashboardData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [busyReminderId, setBusyReminderId] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const selectedDateKey = formatDateKey(selectedDate)
  const todayDateKey = formatDateKey(todayDate)

  useEffect(() => {
    const timer = window.setInterval(() => setTodayDate(getToday()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!token || !user?.id) return undefined

    let active = true
    async function loadDashboard() {
      setIsRefreshing(true)
      setLoadError('')
      try {
        const [
          medicines,
          schedules,
          dueReminders,
          historyResponse,
          healthConditions,
          adherenceReport,
        ] = await Promise.all([
          getMyMedicines(token),
          getMyMedicationSchedules(token),
          getDueMedicationReminders(token),
          getMyMedicationHistory(token, {
            time_range: 'custom',
            start_date: selectedDateKey,
            end_date: selectedDateKey,
            status: 'all',
          }),
          getPatientHealthConditions(token, user.id),
          getMyMedicationAnalytics(token, {
            time_range: 'custom',
            start_date: selectedDateKey,
            end_date: selectedDateKey,
          }),
        ])
        if (active) {
          setDashboardData({
            medicines,
            schedules,
            dueReminders,
            history: historyResponse.items,
            healthConditions,
            adherenceReport,
          })
        }
      } catch (requestError) {
        if (active) {
          setLoadError(
            requestError.message || 'Unable to load your medication dashboard.',
          )
        }
      } finally {
        if (active) {
          setIsLoading(false)
          setIsRefreshing(false)
        }
      }
    }

    void loadDashboard()
    return () => {
      active = false
    }
  }, [token, user?.id, selectedDateKey, refreshKey])

  useEffect(() => {
    function refreshDashboard() {
      setRefreshKey((current) => current + 1)
    }

    window.addEventListener('pillsync:medicines-changed', refreshDashboard)
    window.addEventListener('pillsync:schedules-changed', refreshDashboard)
    window.addEventListener('pillsync:reminders-changed', refreshDashboard)
    window.addEventListener('pillsync:refill-reminders-changed', refreshDashboard)
    window.addEventListener(
      'pillsync:health-conditions-changed',
      refreshDashboard,
    )
    return () => {
      window.removeEventListener('pillsync:medicines-changed', refreshDashboard)
      window.removeEventListener('pillsync:schedules-changed', refreshDashboard)
      window.removeEventListener('pillsync:reminders-changed', refreshDashboard)
      window.removeEventListener('pillsync:refill-reminders-changed', refreshDashboard)
      window.removeEventListener(
        'pillsync:health-conditions-changed',
        refreshDashboard,
      )
    }
  }, [])

  const medicines = dashboardData?.medicines ?? EMPTY_LIST
  const schedules = dashboardData?.schedules ?? EMPTY_LIST
  const dueReminders = dashboardData?.dueReminders ?? EMPTY_LIST
  const history = dashboardData?.history ?? EMPTY_LIST
  const healthConditions = dashboardData?.healthConditions ?? EMPTY_LIST
  const doseRows = useMemo(
    () =>
      buildDoseRows(
        selectedDate,
        medicines,
        schedules,
        history,
        dueReminders,
        healthConditions,
      ),
    [
      selectedDate,
      medicines,
      schedules,
      history,
      dueReminders,
      healthConditions,
    ],
  )
  const doseCounts = useMemo(
    () => ({
      total: doseRows.length,
      taken: doseRows.filter((dose) => dose.status === 'taken').length,
      missed: doseRows.filter((dose) => dose.status === 'missed').length,
      pending: doseRows.filter((dose) => dose.status === 'pending').length,
    }),
    [doseRows],
  )
  const adherenceSummary = dashboardData?.adherenceReport?.summary
  const adherenceRate = adherenceSummary?.adherence_percentage ?? null

  function moveSelectedDate(days) {
    setSelectedDate((current) => {
      const nextDate = new Date(current)
      nextDate.setDate(nextDate.getDate() + days)
      return nextDate
    })
    setActionError('')
    setActionMessage('')
  }

  async function respondToReminder(reminder, action) {
    if (!Number.isInteger(reminder?.id) || reminder.id <= 0) {
      setActionError('This reminder is not available for a response.')
      return
    }

    setActionError('')
    setActionMessage('')
    setBusyReminderId(reminder.id)
    try {
      const updatedReminder =
        action === 'taken'
          ? await markMedicationReminderTaken(token, reminder.id)
          : action === 'missed'
            ? await markMedicationReminderMissed(token, reminder.id)
            : await snoozeMedicationReminder(token, reminder.id, 10)
      const historyStatus = action === 'snooze' ? 'pending' : action
      const updatedEntry = {
        patient_id: updatedReminder.patient_id,
        medicine_id: updatedReminder.medicine_id,
        schedule_id: updatedReminder.schedule_id,
        reminder_id: updatedReminder.id,
        scheduled_at: updatedReminder.scheduled_at,
        medicine_name: updatedReminder.medicine_name,
        dosage_snapshot: updatedReminder.dosage_per_dose,
        status: historyStatus,
        action_at: updatedReminder.action_at,
        notes: null,
      }

      setDashboardData((current) => {
        if (!current) return current
        const existingEntry = current.history.some(
          (entry) => entry.reminder_id === updatedReminder.id,
        )
        return {
          ...current,
          dueReminders: current.dueReminders.filter(
            (item) => item.id !== updatedReminder.id,
          ),
          history: existingEntry
            ? current.history.map((entry) =>
                entry.reminder_id === updatedReminder.id
                  ? { ...entry, ...updatedEntry }
                  : entry,
              )
            : [...current.history, updatedEntry],
        }
      })
      setActionMessage(
        action === 'snooze'
          ? `${updatedReminder.medicine_name} snoozed for 10 minutes.`
          : `${updatedReminder.medicine_name} marked as ${action}.`,
      )
      window.dispatchEvent(new Event('pillsync:reminders-changed'))
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setActionError(
        requestError.message || 'Unable to update this medication reminder.',
      )
    } finally {
      setBusyReminderId(null)
    }
  }

  const activeMedicineCount = medicines.filter(
    (medicine) => medicine.is_active,
  ).length
  const dateSwitcherLabel =
    selectedDateKey === todayDateKey
      ? `Today · ${formatDateLabel(selectedDate)}`
      : formatDateLabel(selectedDate)

  return (
    <DashboardLayout role="patient" dueReminderCount={dueReminders.length}>
      <div className="patient-dashboard">
        <header className="patient-dashboard-heading">
          <div>
            <p className="patient-dashboard-eyebrow">
              {formatDateLabel(todayDate)}
            </p>
            <h1>Welcome back, {user.full_name}</h1>
            <p>Here’s your medication plan and progress for the day.</p>
          </div>
          <Link className="patient-profile-link" to="/patient/profile">
            View my profile <ArrowRight size={16} />
          </Link>
        </header>

        <GoogleCalendarConnection />

        {(loadError || actionError || actionMessage) && (
          <div className="patient-dashboard-feedback" aria-live="polite">
            {loadError && <Notice variant="error">{loadError}</Notice>}
            {actionError && <Notice variant="error">{actionError}</Notice>}
            {actionMessage && <Notice variant="success">{actionMessage}</Notice>}
          </div>
        )}

        <div className="metrics-grid patient-kpi-grid">
          <MetricCard
            label="Total Medicines"
            value={isLoading ? '—' : medicines.length}
            detail={
              isLoading
                ? 'Loading your medicines'
                : `${activeMedicineCount} active`
            }
            icon={Pill}
            tone="blue"
          />
          <MetricCard
            label={
              selectedDateKey === todayDateKey
                ? "Today's Doses"
                : 'Doses on selected date'
            }
            value={isLoading ? '—' : doseCounts.total}
            detail={isLoading ? 'Loading your schedule' : 'Planned doses'}
            icon={CalendarDays}
            tone="purple"
          />
          <MetricCard
            label="Doses Taken"
            value={isLoading ? '—' : doseCounts.taken}
            detail={isLoading ? 'Loading dose history' : 'For the selected date'}
            icon={Check}
            tone="green"
          />
          <MetricCard
            label="Doses Missed"
            value={isLoading ? '—' : doseCounts.missed}
            detail={isLoading ? 'Loading dose history' : 'For the selected date'}
            icon={Clock3}
            tone="orange"
          />
        </div>

        <div className="patient-overview-grid">
          <Panel
            title="Today's Medication Schedule"
            subtitle="Your scheduled doses and their current status."
            className="patient-overview-panel patient-today-panel"
            id="today-schedule"
            action={
              <div className="patient-date-switcher" aria-label="Choose schedule date">
                <button
                  type="button"
                  aria-label="Previous day"
                  onClick={() => moveSelectedDate(-1)}
                >
                  <ArrowLeft size={16} />
                </button>
                <span>{dateSwitcherLabel}</span>
                <button
                  type="button"
                  aria-label="Next day"
                  onClick={() => moveSelectedDate(1)}
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            }
          >
            {isLoading ? (
              <p className="patient-empty-state">Loading your medication schedule…</p>
            ) : doseRows.length === 0 ? (
              <div className="patient-empty-state">
                <CalendarDays size={24} />
                <p>No doses are scheduled for this date.</p>
                <Link to="/patient/schedule">Create a medication schedule</Link>
              </div>
            ) : (
              <div className="patient-dose-list">
                {doseRows.map((dose) => (
                  <article className="patient-dose-row" key={dose.id}>
                    <span className="patient-dose-icon">
                      <Pill size={18} />
                    </span>
                    <div className="patient-dose-medicine">
                      <strong>{dose.medicine.medicine_name}</strong>
                      <small>{dose.conditionName}</small>
                      <span>{dose.historyEntry?.dosage_snapshot || dose.medicine.dosage}</span>
                    </div>
                    <span className="patient-dose-time">
                      <Clock3 size={14} />
                      {formatClock(dose.scheduledTime)}
                    </span>
                    <div className="patient-dose-response">
                      <span className={`patient-dose-status patient-dose-status-${dose.status}`}>
                        {dose.status[0].toUpperCase() + dose.status.slice(1)}
                      </span>
                      {dose.status === 'pending' && dose.reminder && (
                        <div className="patient-dose-actions">
                          <button
                            type="button"
                            disabled={busyReminderId !== null}
                            onClick={() => respondToReminder(dose.reminder, 'taken')}
                          >
                            <Check size={14} /> Taken
                          </button>
                          <button
                            type="button"
                            disabled={busyReminderId !== null}
                            onClick={() => respondToReminder(dose.reminder, 'snooze')}
                          >
                            <Clock3 size={14} /> Snooze
                          </button>
                          <button
                            type="button"
                            disabled={busyReminderId !== null}
                            onClick={() => respondToReminder(dose.reminder, 'missed')}
                          >
                            <X size={14} /> Missed
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Panel>

          <Panel
            title="Medication Adherence"
            subtitle="Taken doses compared with your planned doses."
            className="patient-overview-panel patient-adherence-panel"
            id="reports"
            action={
              <Link className="patient-panel-link" to="/patient/history">
                History <ArrowRight size={14} />
              </Link>
            }
          >
            <div className="patient-adherence-summary">
              <div
                className="patient-adherence-ring"
                style={{ '--adherence': `${adherenceRate ?? 0}%` }}
                role="img"
                aria-label={adherenceRate === null ? 'No eligible medication doses for adherence today' : `Medication adherence ${adherenceRate} percent today`}
              >
                <div>
                  <strong>{isLoading ? '--' : adherenceRate === null ? '--' : `${adherenceRate}%`}</strong>
                  <span>adherence</span>
                </div>
              </div>
              <div className="patient-adherence-counts">
                <div>
                  <span className="patient-count-dot patient-count-dot-taken" />
                  <span>Doses Taken</span>
                  <strong>{isLoading ? '--' : adherenceSummary?.taken_doses ?? 0}</strong>
                </div>
                <div>
                  <span className="patient-count-dot patient-count-dot-missed" />
                  <span>Doses Missed</span>
                  <strong>{isLoading ? '--' : adherenceSummary?.missed_doses ?? 0}</strong>
                </div>
                <div>
                  <span className="patient-count-dot patient-count-dot-total" />
                  <span>Eligible Doses</span>
                  <strong>{isLoading ? '--' : adherenceSummary?.total_scheduled_doses ?? 0}</strong>
                </div>
                <div>
                  <span className="patient-count-dot patient-count-dot-postponed" />
                  <span>Postponed</span>
                  <strong>{isLoading ? '--' : adherenceSummary?.postponed_doses ?? 0}</strong>
                </div>
              </div>
            </div>
            {!isLoading && adherenceRate === null && (
              <p className="patient-adherence-note">
                No eligible doses have passed their scheduled time today. Future doses are excluded.
              </p>
            )}
          </Panel>

          <Panel
            title="Quick Actions"
            subtitle="Shortcuts to your medication tools."
            className="patient-overview-panel patient-quick-actions-panel"
            action={<span className="patient-shortcut-label">Shortcuts</span>}
          >
            <div className="patient-quick-actions">
              <Link to="/patient/medicines">
                <span className="patient-quick-icon patient-quick-icon-blue">
                  <Plus size={18} />
                </span>
                <span>
                  <strong>Add Medicine</strong>
                  <small>Manage your medicines</small>
                </span>
                <ArrowRight size={16} />
              </Link>
              <Link to="/patient/schedule">
                <span className="patient-quick-icon patient-quick-icon-purple">
                  <CalendarDays size={18} />
                </span>
                <span>
                  <strong>Medication Schedule</strong>
                  <small>Plan your dose times</small>
                </span>
                <ArrowRight size={16} />
              </Link>
              <Link to="/patient/reports">
                <span className="patient-quick-icon patient-quick-icon-green">
                  <Activity size={18} />
                </span>
                <span>
                  <strong>View Reports</strong>
                  <small>Review adherence</small>
                </span>
                <ArrowRight size={16} />
              </Link>
              <Link to="/patient/history">
                <span className="patient-quick-icon patient-quick-icon-orange">
                  <History size={18} />
                </span>
                <span>
                  <strong>Medication History</strong>
                  <small>Browse past doses</small>
                </span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </Panel>
        </div>

              </div>
    </DashboardLayout>
  )
}

export default PatientDashboardPage
