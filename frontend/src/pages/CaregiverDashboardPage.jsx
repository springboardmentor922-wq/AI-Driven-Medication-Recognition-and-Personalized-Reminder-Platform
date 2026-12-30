import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Pill,
  RefreshCw,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { getMyCaregiverDashboard } from '../api/client.js'
import { MetricCard, PageHeading, Panel, StatusBadge } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'

const EMPTY_LIST = []

const scheduleFilters = [
  { value: 'all', label: 'All Patients' },
  { value: 'pending', label: 'Pending' },
  { value: 'taken', label: 'Taken' },
]

function getTodayLabel() {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date())
}

function formatTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatDays(value) {
  if (value < 1) return 'less than 1 day'
  const days = Math.ceil(value)
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

function initialsFor(name) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function doseStatusTone(status) {
  if (status === 'taken') return 'green'
  if (status === 'missed') return 'orange'
  return 'blue'
}

function CaregiverDashboardPage() {
  const { token } = useAuth()
  const [dashboard, setDashboard] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [scheduleFilter, setScheduleFilter] = useState('all')
  const [selectedPatientId, setSelectedPatientId] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [todayLabel] = useState(getTodayLabel)

  useEffect(() => {
    let active = true

    async function loadDashboard(showLoading = true) {
      if (showLoading && active) setIsLoading(true)
      if (active) setError('')
      try {
        const result = await getMyCaregiverDashboard(token)
        if (active) setDashboard(result)
      } catch (requestError) {
        if (active) {
          setError(requestError.message || 'Unable to load your caregiver dashboard.')
        }
      } finally {
        if (active && showLoading) setIsLoading(false)
      }
    }

    void loadDashboard()
    const timer = window.setInterval(() => void loadDashboard(false), 60_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [token, reloadKey])

  const patients = dashboard?.patients ?? EMPTY_LIST
  const todaySchedules = dashboard?.today_schedules ?? EMPTY_LIST
  const refillAlerts = dashboard?.refill_alerts ?? EMPTY_LIST
  const summary = dashboard?.summary
  const hasDashboard = dashboard !== null
  const selectedPatient =
    patients.find((patient) => patient.patient_id === selectedPatientId) ??
    patients[0] ??
    null
  const filteredSchedules =
    scheduleFilter === 'all'
      ? todaySchedules
      : todaySchedules.filter((dose) => dose.status === scheduleFilter)
  const missedDoses = todaySchedules.filter((dose) => dose.status === 'missed')
  const completedDoseCount =
    (summary?.doses_taken_today ?? 0) + (summary?.missed_doses_today ?? 0)
  const adherencePercent = completedDoseCount
    ? Math.round(((summary?.doses_taken_today ?? 0) / completedDoseCount) * 100)
    : null
  const alertsCount = missedDoses.length + refillAlerts.length

  function openPatientDetails(patientId) {
    setSelectedPatientId(patientId)
    window.setTimeout(() => {
      document.getElementById('patient-detail')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }, 0)
  }

  return (
    <DashboardLayout role="caregiver" dueReminderCount={alertsCount}>
      <div className="caregiver-dashboard">
        <PageHeading
          eyebrow={todayLabel}
          title="Caregiver Dashboard"
          description="A clear view of your assigned patients and today's medication progress."
        />

        {error && (
          <div className="caregiver-dashboard-error">
            <Notice variant="error">{error}</Notice>
            <button
              className="button button-secondary caregiver-retry-button"
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              <RefreshCw size={15} /> Retry
            </button>
          </div>
        )}

        <div className="metrics-grid caregiver-metrics-grid">
          <MetricCard
            label="Assigned Patients"
            value={isLoading ? '…' : hasDashboard ? String(summary.assigned_patients) : '—'}
            detail="Linked to your caregiver account"
            icon={UsersRound}
            tone="blue"
          />
          <MetricCard
            label="Doses Taken Today"
            value={isLoading ? '…' : hasDashboard ? String(summary.doses_taken_today) : '—'}
            detail="Across assigned patients"
            icon={CheckCircle2}
            tone="green"
          />
          <MetricCard
            label="Missed Doses"
            value={isLoading ? '…' : hasDashboard ? String(summary.missed_doses_today) : '—'}
            detail="Today"
            icon={Clock3}
            tone="orange"
          />
          <MetricCard
            label="Refill Alerts"
            value={isLoading ? '…' : hasDashboard ? String(summary.refill_alerts) : '—'}
            detail="Estimated supply at or below 7 days"
            icon={BellRing}
            tone="purple"
          />
        </div>

        <div className="caregiver-dashboard-grid caregiver-dashboard-grid-main">
          <Panel
            title="My Assigned Patients"
            subtitle="Patient details are limited to current assignments."
            id="patients"
            className="caregiver-patients-panel"
          >
            {isLoading ? (
              <p className="caregiver-empty-state">Loading assigned patients…</p>
            ) : !hasDashboard ? (
              <p className="caregiver-empty-state">Assigned patient data is unavailable.</p>
            ) : patients.length === 0 ? (
              <div className="caregiver-empty-state">
                <UsersRound size={25} />
                <strong>No assigned patients yet</strong>
                <span>Patients linked to your account will appear here.</span>
              </div>
            ) : (
              <div className="caregiver-patient-list">
                {patients.map((patient) => (
                  <article
                    className={`caregiver-assigned-patient${selectedPatient?.patient_id === patient.patient_id ? ' caregiver-assigned-patient-selected' : ''}`}
                    key={patient.patient_id}
                  >
                    <span className="caregiver-patient-avatar">
                      {initialsFor(patient.full_name)}
                    </span>
                    <div className="caregiver-assigned-patient-copy">
                      <strong>{patient.full_name}</strong>
                      <span>
                        {patient.age === null ? 'Age not provided' : `${patient.age} years old`}
                      </span>
                      <small>
                        {patient.conditions.length
                          ? patient.conditions.map((condition) => condition.name).join(' · ')
                          : 'No health conditions recorded'}
                      </small>
                    </div>
                    <button
                      className="caregiver-view-button"
                      type="button"
                      onClick={() => openPatientDetails(patient.patient_id)}
                    >
                      View <ChevronRight size={16} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </Panel>

          <Panel
            title="Medication Adherence"
            subtitle="Taken vs. missed doses across assigned patients today."
            id="reports"
            className="caregiver-adherence-panel"
          >
            {isLoading ? (
              <p className="caregiver-empty-state">Loading adherence…</p>
            ) : !hasDashboard ? (
              <p className="caregiver-empty-state">Adherence data is unavailable.</p>
            ) : (
              <div className="caregiver-adherence-content">
                <div
                  className={`caregiver-adherence-ring${completedDoseCount === 0 ? ' caregiver-adherence-ring-empty' : ''}`}
                  style={{
                    background:
                      completedDoseCount > 0
                        ? `conic-gradient(#51ad87 0 ${(summary.doses_taken_today / completedDoseCount) * 100}%, #e78378 ${(summary.doses_taken_today / completedDoseCount) * 100}% 100%)`
                        : undefined,
                  }}
                  role="img"
                  aria-label={
                    adherencePercent === null
                      ? 'No completed doses today'
                      : `${adherencePercent}% adherence today`
                  }
                >
                  <div>
                    <strong>{adherencePercent === null ? '—' : `${adherencePercent}%`}</strong>
                    <span>adherence</span>
                  </div>
                </div>
                <div className="caregiver-adherence-legend">
                  <div>
                    <span className="caregiver-legend-dot caregiver-legend-taken" />
                    <span>Doses Taken</span>
                    <strong>{summary?.doses_taken_today ?? 0}</strong>
                  </div>
                  <div>
                    <span className="caregiver-legend-dot caregiver-legend-missed" />
                    <span>Missed Doses</span>
                    <strong>{summary?.missed_doses_today ?? 0}</strong>
                  </div>
                  <div>
                    <span className="caregiver-legend-dot caregiver-legend-pending" />
                    <span>Pending Doses</span>
                    <strong>
                      {Math.max(
                        0,
                        (summary?.total_doses_today ?? 0) - completedDoseCount,
                      )}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </Panel>
        </div>

        <Panel
          title="Today's Medication Schedule"
          subtitle="Live dose statuses for all assigned patients."
          id="schedule"
          className="caregiver-schedule-panel"
        >
          <div className="caregiver-schedule-toolbar">
            <div className="caregiver-filter-tabs" role="tablist" aria-label="Filter schedule">
              {scheduleFilters.map((filter) => (
                <button
                  aria-selected={scheduleFilter === filter.value}
                  className={scheduleFilter === filter.value ? 'caregiver-filter-active' : ''}
                  key={filter.value}
                  onClick={() => setScheduleFilter(filter.value)}
                  role="tab"
                  type="button"
                >
                  {filter.label}
                </button>
              ))}
            </div>
            <span className="caregiver-schedule-date">
              <CalendarDays size={15} /> {todayLabel}
            </span>
          </div>
          {isLoading ? (
            <p className="caregiver-empty-state">Loading today's schedule…</p>
          ) : !hasDashboard ? (
            <p className="caregiver-empty-state">Today's schedule is unavailable.</p>
          ) : filteredSchedules.length === 0 ? (
            <p className="caregiver-empty-state">
              {scheduleFilter === 'all'
                ? 'No doses are scheduled for today.'
                : `No ${scheduleFilter} doses for today.`}
            </p>
          ) : (
            <div className="caregiver-dose-list">
              {filteredSchedules.map((dose) => (
                <article className="caregiver-dose-row" key={dose.id}>
                  <span className="caregiver-dose-icon"><Pill size={18} /></span>
                  <div className="caregiver-dose-details">
                    <strong>{dose.medicine_name}</strong>
                    <span>{dose.dosage}</span>
                    <button
                      className="caregiver-inline-link"
                      type="button"
                      onClick={() => openPatientDetails(dose.patient_id)}
                    >
                      {dose.patient_name}
                    </button>
                  </div>
                  <span className="caregiver-dose-time">
                    <Clock3 size={15} /> {formatTime(dose.scheduled_at)}
                  </span>
                  <StatusBadge tone={doseStatusTone(dose.status)}>
                    {dose.status[0].toUpperCase() + dose.status.slice(1)}
                  </StatusBadge>
                </article>
              ))}
            </div>
          )}
        </Panel>

        <div className="caregiver-dashboard-grid caregiver-dashboard-grid-bottom">
          <Panel
            title="Alerts & Reminders"
            subtitle="Missed doses and estimated low-stock medicines."
            id="alerts"
            className="caregiver-alerts-panel"
          >
            <span className="caregiver-anchor" id="refills" />
            {isLoading ? (
              <p className="caregiver-empty-state">Loading alerts…</p>
            ) : !hasDashboard ? (
              <p className="caregiver-empty-state">Alerts are unavailable.</p>
            ) : missedDoses.length === 0 && refillAlerts.length === 0 ? (
              <div className="caregiver-empty-state caregiver-empty-compact">
                <ShieldCheck size={23} />
                <strong>No active alerts</strong>
                <span>There are no missed doses or low-stock medicines today.</span>
              </div>
            ) : (
              <div className="caregiver-alert-list">
                {missedDoses.map((dose) => (
                  <article className="caregiver-alert-row caregiver-alert-missed" key={`missed-${dose.id}`}>
                    <span className="caregiver-alert-icon"><AlertTriangle size={17} /></span>
                    <div>
                      <strong>{dose.medicine_name} was missed</strong>
                      <span>
                        {dose.patient_name} · {formatTime(dose.scheduled_at)}
                      </span>
                    </div>
                    <button
                      className="caregiver-view-button"
                      type="button"
                      onClick={() => openPatientDetails(dose.patient_id)}
                    >
                      View <ChevronRight size={16} />
                    </button>
                  </article>
                ))}
                {refillAlerts.map((alert) => (
                  <article
                    className="caregiver-alert-row caregiver-alert-refill"
                    key={`refill-${alert.patient_id}-${alert.medicine_id}`}
                  >
                    <span className="caregiver-alert-icon"><Pill size={17} /></span>
                    <div>
                      <strong>Refill {alert.medicine_name}</strong>
                      <span>
                        {alert.patient_name} - about {formatDays(alert.remaining_days)} remaining - estimated empty {new Date(`${alert.estimated_depletion_date}T00:00:00`).toLocaleDateString()}
                      </span>
                    </div>
                    <button
                      className="caregiver-view-button"
                      type="button"
                      onClick={() => openPatientDetails(alert.patient_id)}
                    >
                      View <ChevronRight size={16} />
                    </button>
                  </article>
                ))}
              </div>
            )}
            {refillAlerts.length > 0 && (
              <p className="caregiver-stock-assumption">
                Future use is schedule-based. Only doses confirmed as taken reduce available stock; missed doses are not counted as consumed.
              </p>
            )}
          </Panel>

          <Panel
            title="Patient Medication Details"
            subtitle={
              selectedPatient
                ? `Reviewing ${selectedPatient.full_name}'s medicines and schedules.`
                : 'Select an assigned patient to inspect their care plan.'
            }
            id="patient-detail"
            className="caregiver-patient-detail-panel"
          >
            {selectedPatient ? (
              <>
                <div className="caregiver-detail-patient">
                  <span className="caregiver-patient-avatar">
                    {initialsFor(selectedPatient.full_name)}
                  </span>
                  <div>
                    <strong>{selectedPatient.full_name}</strong>
                    <span>
                      {selectedPatient.age === null
                        ? 'Age not provided'
                        : `${selectedPatient.age} years old`}
                    </span>
                  </div>
                  <StatusBadge tone="green">Assigned</StatusBadge>
                </div>
                <div className="caregiver-detail-group">
                  <h3><Pill size={16} /> Medicines</h3>
                  {selectedPatient.medicines.length === 0 ? (
                    <p className="caregiver-detail-empty">No medicines recorded.</p>
                  ) : (
                    selectedPatient.medicines.map((medicine) => (
                      <div className="caregiver-detail-row" key={medicine.id}>
                        <div>
                          <strong>{medicine.medicine_name}</strong>
                          <span>
                            {medicine.dosage} - {medicine.available_quantity === null
                              ? `${medicine.total_quantity} entered; unit or dose data needed`
                              : `${medicine.available_quantity} ${medicine.quantity_unit} available`}
                            {medicine.confirmed_consumed_quantity > 0
                              ? ` - ${medicine.confirmed_consumed_quantity} confirmed taken`
                              : ''}


                          </span>
                          {medicine.scan_history.length > 0 && (
                            <span className="caregiver-medicine-scan">
                              Confirmed scan
                              {medicine.scan_history[0].brand_name
                                ? ` · ${medicine.scan_history[0].brand_name}`
                                : ''}
                              {medicine.scan_history[0].expiry_date
                                ? ` · Expires ${medicine.scan_history[0].expiry_date}`
                                : ''}
                              {medicine.scan_history[0].batch_number
                                ? ` · Batch ${medicine.scan_history[0].batch_number}`
                                : ''}
                              {medicine.scan_history[0].manufacturer
                                ? ` · ${medicine.scan_history[0].manufacturer}`
                                : ''}
                            </span>
                          )}
                        </div>
                        <span className={`caregiver-stock-label${['running_low', 'refill_required', 'out_of_stock'].includes(medicine.refill_status) ? ' caregiver-stock-low' : ''}`}>
                          {medicine.refill_status === 'discontinued'
                            ? 'Discontinued'
                            : medicine.refill_status === 'unavailable'
                              ? medicine.prediction_note || 'Estimate unavailable'
                              : medicine.refill_status === 'out_of_stock'
                                ? 'Out of stock'
                                : `${medicine.refill_status === 'sufficient_stock' ? 'Sufficient' : medicine.refill_status === 'running_low' ? 'Running low' : 'Refill soon'} - ${formatDays(medicine.remaining_days)}`}
                        </span>
                        {medicine.estimated_depletion_date && (
                          <small className="caregiver-stock-depletion">
                            Estimated depletion {new Date(`${medicine.estimated_depletion_date}T00:00:00`).toLocaleDateString()}
                          </small>
                        )}
                      </div>
                    ))
                  )}
                </div>
                <div className="caregiver-detail-group">
                  <h3><CalendarDays size={16} /> Medication Schedule</h3>
                  {(() => {
                    const activeSchedules = selectedPatient.schedules.filter((schedule) => {
                      const medicine = selectedPatient.medicines.find(
                        (item) => item.id === schedule.medicine_id,
                      )
                      return schedule.is_active && Boolean(medicine?.is_active)
                    })
                    return activeSchedules.length === 0 ? (
                      <p className="caregiver-detail-empty">No active schedules recorded.</p>
                    ) : (
                      activeSchedules.map((schedule) => {
                        const medicine = selectedPatient.medicines.find(
                          (item) => item.id === schedule.medicine_id,
                        )
                        return (
                          <div className="caregiver-detail-row" key={schedule.id}>
                            <div>
                              <strong>{medicine?.medicine_name ?? 'Medication'}</strong>
                              <span>
                                {schedule.dosage_per_dose} · {schedule.frequency.replaceAll('_', ' ')}
                                {' · '}
                                {schedule.repeat_type === 'daily'
                                  ? 'Every day'
                                  : schedule.repeat_days.join(', ')}
                              </span>
                            </div>
                            <span className="caregiver-schedule-times">
                              {schedule.scheduled_times
                                .map((timeValue) =>
                                  new Intl.DateTimeFormat(undefined, {
                                    hour: 'numeric',
                                    minute: '2-digit',
                                  }).format(new Date(`2000-01-01T${timeValue}`)),
                                )
                                .join(', ')}
                            </span>
                          </div>
                        )
                      })
                    )
                  })()}
                </div>
              </>
            ) : (
              <div className="caregiver-empty-state caregiver-detail-empty-state">
                <UserRound size={24} />
                <span>
                  {hasDashboard
                    ? 'Patient medication details will appear when an assignment is available.'
                    : 'Patient medication details are unavailable.'}
                </span>
              </div>
            )}
          </Panel>
        </div>

        <section className="caregiver-settings" id="settings">
          <div>
            <h2>Settings</h2>
            <p>Update your caregiver contact details and account information.</p>
          </div>
          <Link className="caregiver-profile-link" to="/caregiver/profile">
            My Profile <ArrowRight size={15} />
          </Link>
        </section>

        {!isLoading && dashboard && patients.length > 0 && (
          <p className="caregiver-access-note">
            <ShieldCheck size={14} /> Patient information is visible only while your assignment is active.
          </p>
        )}
      </div>
    </DashboardLayout>
  )
}

export default CaregiverDashboardPage
