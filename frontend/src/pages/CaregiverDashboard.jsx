import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  HeartHandshake,
  LayoutDashboard,
  Pill,
  RefreshCw,
  ShieldCheck,
  Users,
  MessageCircle,
} from 'lucide-react'

import { useAuth } from '../context/AuthContext'
import DashboardLayout from '../components/DashboardLayout'
import AnalyticsPage from './AnalyticsPage'
import api from '../services/api'
import './caregiver-dashboard.css'

const navItems = [
  { id: 'overview', label: 'Care overview', icon: LayoutDashboard },
  { id: 'patients', label: 'My patients', icon: Users },
  { id: 'coordination', label: 'Care coordination', icon: HeartHandshake },
  { id: 'appointments', label: 'Appointments', icon: CalendarDays },
  { id: 'analytics', label: 'Patient analytics', icon: BarChart3 },
]

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function shortName(user) {
  const name = user?.full_name || user?.name || user?.email?.split('@')[0] || 'there'
  return name.trim().split(/\s+/)[0]
}

function dateLabel() {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
}

function timeLabel(value) {
  if (!value) return 'Time unavailable'
  return new Date(value).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function dateTimeLabel(value) {
  if (!value) return 'Date unavailable'
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function Stat({ icon: Icon, label, value, detail, tone = 'mint' }) {
  return (
    <article className="cg-stat">
      <div className={`cg-stat-icon ${tone}`}><Icon size={19} /></div>
      <span className="cg-stat-label">{label}</span>
      <strong className="cg-stat-value">{value}</strong>
      <small>{detail}</small>
    </article>
  )
}

function Empty({ icon: Icon = Activity, title, detail }) {
  return (
    <div className="cg-empty">
      <span><Icon size={22} /></span>
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  )
}

function Status({ value }) {
  const status = (value || 'pending').toLowerCase()
  return <span className={`cg-status ${status}`}>{status}</span>
}

export default function CaregiverDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [activePage, setActivePage] = useState('overview')
  const [dashboard, setDashboard] = useState(null)
  const [selectedPatientId, setSelectedPatientId] = useState(null)
  const [selectedAnalyticsPatientProfileId, setSelectedAnalyticsPatientProfileId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = async () => {
    setLoading(true)
    setError('')

    try {
      const response = await api.get('/api/caregiver/dashboard')
      setDashboard(response.data)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Unable to load caregiver information. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const patients = dashboard?.patients || []
  const summary = dashboard?.summary || {}

  const selectedAnalyticsPatient = useMemo(
    () =>
      patients.find(
        (patient) => patient.profile_id === selectedAnalyticsPatientProfileId
      ) ||
      patients.find((patient) => patient.profile_id) ||
      null,
    [patients, selectedAnalyticsPatientProfileId],
  )
  const selectedPatient = useMemo(
    () => patients.find((patient) => patient.id === selectedPatientId) || patients[0] || null,
    [patients, selectedPatientId],
  )

  const allReminders = useMemo(
    () => patients.flatMap((patient) =>
      (patient.reminders || []).map((reminder) => ({
        ...reminder,
        patient_name: patient.name,
      })),
    ).sort((a, b) => new Date(a.scheduled_for) - new Date(b.scheduled_for)),
    [patients],
  )

  const allHistory = useMemo(
    () => patients.flatMap((patient) =>
      (patient.history || []).map((item) => ({
        ...item,
        patient_name: patient.name,
      })),
    ).sort((a, b) => new Date(b.scheduled_for) - new Date(a.scheduled_for)),
    [patients],
  )

  const handleNavigation = (page) => setActivePage(page)

  const openPatient = (patient) => {
    setSelectedPatientId(patient.id)
    setActivePage('patients')
  }

  return (
    <DashboardLayout
      roleLabel="Caregiver"
      navItems={navItems}
      activePage={activePage}
      onNavigate={handleNavigation}
    >
      <main className="cg-page">
        <section className="cg-heading">
          <div>
            <span className="cg-eyebrow"><HeartHandshake size={14} /> CAREGIVER WORKSPACE</span>
            <h1>{greeting()}, {shortName(user)}.</h1>
            <p>Stay informed about your connected patients and their daily medication routines.</p>
          </div>
          <div className="cg-date"><CalendarDays size={15} /> {dateLabel()}</div>
        </section>

        {error && (
          <div className="cg-error">
            <AlertTriangle size={18} />
            <span>{error}</span>
            <button type="button" onClick={loadDashboard}><RefreshCw size={15} /> Retry</button>
          </div>
        )}

        {loading ? (
          <div className="cg-loading"><span className="cg-spinner" /> Loading your care dashboard...</div>
        ) : (
          <>
            {activePage === 'overview' && (
              <>
                <section className="cg-hero">
                  <div>
                    <span><ShieldCheck size={15} /> CONNECTED CARE, CLEARER ROUTINES</span>
                    <h2>Care that stays<br />in sync.</h2>
                    <p>Monitor assigned patients, review today's medication activity, and keep upcoming visits in view.</p>
                    <button type="button" onClick={() => setActivePage('patients')}>
                      View my patients <ArrowRight size={15} />
                    </button>
                    <button type="button" className="cc-launch-button" onClick={() => navigate('/care-chat')}>
                      <MessageCircle size={16} /> Care Chat
                    </button>
                  </div>
                  <div className="cg-hero-art"><HeartHandshake size={76} strokeWidth={1.35} /></div>
                </section>

                <section className="cg-stats">
                  <Stat icon={Users} label="Assigned patients" value={summary.assigned_patients ?? 0} detail="Your connected patients" />
                  <Stat icon={CheckCircle2} label="Doses taken" value={summary.taken_today ?? 0} detail="Recorded for today" tone="blue" />
                  <Stat icon={AlertTriangle} label="Missed doses" value={summary.missed_today ?? 0} detail="Recorded for today" tone="peach" />
                  <Stat icon={Pill} label="Refill alerts" value={summary.refill_alerts ?? 0} detail="Five or fewer units remaining" tone="purple" />
                </section>

                <div className="cg-grid">
                  <section className="cg-panel">
                    <div className="cg-panel-head">
                      <div><h2>My patients</h2><p>Patients assigned to your caregiver account</p></div>
                      <button type="button" onClick={() => setActivePage('patients')}>View all <ArrowRight size={14} /></button>
                    </div>
                    {patients.length ? (
                      <div className="cg-patient-list">
                        {patients.slice(0, 5).map((patient) => (
                          <button className="cg-patient-row" key={patient.id} onClick={() => openPatient(patient)}>
                            <span className="cg-avatar">{patient.name?.trim()?.charAt(0)?.toUpperCase() || 'P'}</span>
                            <span className="cg-patient-copy">
                              <strong>{patient.name}</strong>
                              <small>{patient.relationship} · {(patient.medications || []).filter((m) => m.is_active).length} active medications</small>
                            </span>
                            <ArrowRight size={16} />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <Empty icon={Users} title="No patients assigned yet" detail="Patients will appear here once an assignment is linked to your caregiver profile." />
                    )}
                  </section>

                  <section className="cg-panel">
                    <div className="cg-panel-head">
                      <div><h2>Today's medication activity</h2><p>Reminder records for your assigned patients</p></div>
                      <Clock3 size={18} />
                    </div>
                    {allReminders.length ? (
                      <div className="cg-activity-list">
                        {allReminders.slice(0, 7).map((item) => (
                          <div className="cg-activity-row" key={item.id}>
                            <span className="cg-activity-icon"><Pill size={16} /></span>
                            <span className="cg-activity-copy">
                              <strong>{item.medication_name}</strong>
                              <small>{item.patient_name} · {timeLabel(item.scheduled_for)}</small>
                            </span>
                            <Status value={item.status} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <Empty icon={Clock3} title="No reminders recorded today" detail="Today's medication activity will appear here when reminder records are available." />
                    )}
                  </section>
                </div>

                <div className="cg-grid cg-grid-bottom">
                  <section className="cg-panel">
                    <div className="cg-panel-head">
                      <div><h2>Medication adherence</h2><p>Based on recorded dose history over the last 7 days</p></div>
                      <Activity size={18} />
                    </div>
                    <div className="cg-adherence">
                      <strong>{summary.adherence_percent == null ? '—' : `${summary.adherence_percent}%`}</strong>
                      <span>{summary.history_doses || 0} recorded doses</span>
                    </div>
                    <div className="cg-progress">
                      <span style={{ width: `${summary.adherence_percent ?? 0}%` }} />
                    </div>
                    <p className="cg-muted">
                      {summary.adherence_percent == null
                        ? 'Adherence will be calculated when dose history is available.'
                        : 'Percentage of recorded doses marked as taken.'}
                    </p>
                  </section>

                  <section className="cg-panel">
                    <div className="cg-panel-head">
                      <div><h2>Refill alerts</h2><p>Active medications with five or fewer units</p></div>
                      <AlertTriangle size={18} />
                    </div>
                    {dashboard.refill_alerts?.length ? (
                      dashboard.refill_alerts.map((item, index) => (
                        <div className="cg-alert-row" key={`${item.patient_id}-${item.medication_name}-${index}`}>
                          <span><AlertTriangle size={16} /></span>
                          <div><strong>{item.medication_name}</strong><small>{item.patient_name} · {item.quantity} remaining</small></div>
                        </div>
                      ))
                    ) : (
                      <Empty icon={CheckCircle2} title="No low-stock alerts" detail="No active medication currently meets the low-stock threshold." />
                    )}
                  </section>
                </div>

                <section className="cg-panel cg-appointments-panel">
                  <div className="cg-panel-head">
                    <div><h2>Upcoming appointments</h2><p>Scheduled appointments for assigned patients</p></div>
                    <button type="button" onClick={() => setActivePage('appointments')}>View appointments <ArrowRight size={14} /></button>
                  </div>
                  {dashboard.appointments?.length ? (
                    dashboard.appointments.slice(0, 4).map((item) => (
                      <div className="cg-appointment-row" key={item.id}>
                        <span className="cg-calendar-icon"><CalendarDays size={18} /></span>
                        <div><strong>{item.doctor_name}</strong><small>{item.patient_name} · {item.clinic_name}</small></div>
                        <time>{dateTimeLabel(item.appointment_datetime)}</time>
                      </div>
                    ))
                  ) : (
                    <Empty icon={CalendarDays} title="No upcoming appointments" detail="Scheduled visits for your assigned patients will appear here." />
                  )}
                </section>
              </>
            )}


            {activePage === 'patients' && (
              <section className="cg-detail-layout">
                <div className="cg-panel">
                  <div className="cg-panel-head">
                    <div>
                      <h2>My patients</h2>
                      <p>Only patients assigned to your account are shown</p>
                    </div>
                    <span className="cg-count">{patients.length}</span>
                  </div>

                  {patients.length ? patients.map((patient) => (
                    <button
                      type="button"
                      key={patient.id}
                      className={`cg-patient-row ${selectedPatient?.id === patient.id ? 'selected' : ''}`}
                      onClick={() => setSelectedPatientId(patient.id)}
                    >
                      <span className="cg-avatar">
                        {patient.name?.trim()?.charAt(0)?.toUpperCase() || 'P'}
                      </span>
                      <span className="cg-patient-copy">
                        <strong>{patient.name}</strong>
                        <small>
                          {patient.relationship} · {(patient.medications || []).filter((m) => m.is_active).length} active medications
                        </small>
                      </span>
                      <ArrowRight size={16} />
                    </button>
                  )) : (
                    <Empty
                      icon={Users}
                      title="No assigned patients"
                      detail="Your patient list will populate when an assignment exists."
                    />
                  )}
                </div>

                <div className="cg-monitor-column">
                  {selectedPatient ? (
                    <>
                      <section className="cg-panel">
                        <div className="cg-patient-profile">
                          <span className="cg-avatar large">
                            {selectedPatient.name?.trim()?.charAt(0)?.toUpperCase() || 'P'}
                          </span>
                          <div>
                            <span className="cg-eyebrow">PATIENT PROFILE</span>
                            <h2>{selectedPatient.name}</h2>
                            <p>{selectedPatient.relationship}</p>
                          </div>
                        </div>
                        <div className="cg-mini-stats">
                          <span>
                            <strong>{selectedPatient.medications?.filter((m) => m.is_active).length || 0}</strong>
                            <small>Active medications</small>
                          </span>
                          <span>
                            <strong>{selectedPatient.schedules?.length || 0}</strong>
                            <small>Active schedules</small>
                          </span>
                          <span>
                            <strong>{selectedPatient.reminders?.length || 0}</strong>
                            <small>Today's reminders</small>
                          </span>
                        </div>
                      </section>

                      <section className="cg-panel">
                        <div className="cg-panel-head">
                          <div>
                            <h2>Active medications</h2>
                            <p>Medication information for this patient</p>
                          </div>
                          <Pill size={18} />
                        </div>
                        {(selectedPatient.medications || []).filter((m) => m.is_active).length ? (
                          selectedPatient.medications.filter((m) => m.is_active).map((item) => (
                            <div className="cg-activity-row" key={item.id}>
                              <span className="cg-activity-icon"><Pill size={16} /></span>
                              <span className="cg-activity-copy">
                                <strong>{item.name}</strong>
                                <small>{item.dosage || 'Dosage not specified'} · {item.frequency || 'Frequency not specified'}</small>
                              </span>
                              <ShieldCheck size={16} />
                            </div>
                          ))
                        ) : (
                          <Empty icon={Pill} title="No active medications" detail="Active medications will appear here." />
                        )}
                      </section>

                      <section className="cg-panel">
                        <div className="cg-panel-head">
                          <div>
                            <h2>Medication schedules</h2>
                            <p>Active schedules for this patient</p>
                          </div>
                          <Clock3 size={18} />
                        </div>
                        {selectedPatient.schedules?.length ? selectedPatient.schedules.map((item) => (
                          <div className="cg-activity-row" key={item.id}>
                            <span className="cg-activity-icon"><Pill size={16} /></span>
                            <span className="cg-activity-copy">
                              <strong>{item.medication_name}</strong>
                              <small>{item.dosage} · {item.frequency_type}</small>
                            </span>
                            <time>{item.reminder_time?.slice(0, 5)}</time>
                          </div>
                        )) : (
                          <Empty icon={Pill} title="No active schedules" detail="Active medication schedules will appear here." />
                        )}
                      </section>
                    </>
                  ) : (
                    <section className="cg-panel">
                      <Empty icon={Users} title="Select a patient" detail="Choose an assigned patient to view their profile and medication information." />
                    </section>
                  )}
                </div>
              </section>
            )}

            {activePage === 'coordination' && (
              <>
                <section className="cg-heading">
                  <div>
                    <span className="cg-eyebrow"><HeartHandshake size={14} /> CARE ACTIVITY</span>
                    <h1>Care coordination</h1>
                    <p>Review medication activity across all your assigned patients.</p>
                  </div>
                </section>

                <section className="cg-stats">
                  <Stat
                    icon={Clock3}
                    label="Pending doses"
                    value={summary.pending_today ?? 0}
                    detail="Awaiting today's action"
                    tone="blue"
                  />
                  <Stat
                    icon={AlertTriangle}
                    label="Missed doses"
                    value={summary.missed_today ?? 0}
                    detail="Require attention"
                    tone="peach"
                  />
                  <Stat
                    icon={CheckCircle2}
                    label="Doses taken"
                    value={summary.taken_today ?? 0}
                    detail="Recorded today"
                  />
                </section>

                <section className="cg-panel">
                  <div className="cg-panel-head">
                    <div>
                      <h2>Medication activity across patients</h2>
                      <p>Today's reminders for all connected patients</p>
                    </div>
                    <Activity size={19} />
                  </div>

                  {allReminders.length ? (
                    <div className="cg-activity-list">
                      {allReminders.map((item) => (
                        <div className="cg-activity-row" key={`${item.patient_name}-${item.id}`}>
                          <span className="cg-activity-icon"><Pill size={16} /></span>
                          <span className="cg-activity-copy">
                            <strong>{item.medication_name}</strong>
                            <small>{item.patient_name} · {timeLabel(item.scheduled_for)}</small>
                          </span>
                          <Status value={item.status} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty icon={Clock3} title="No medication activity" detail="Today's reminder activity will appear here." />
                  )}
                </section>

                <section className="cg-panel">
                  <div className="cg-panel-head">
                    <div>
                      <h2>Recent dose history</h2>
                      <p>Recorded dose events across assigned patients · Last 7 days</p>
                    </div>
                    <Activity size={19} />
                  </div>

                  {allHistory.length ? (
                    <div className="cg-activity-list">
                      {allHistory.slice(0, 30).map((item, index) => (
                        <div className="cg-activity-row" key={`${item.patient_name}-${item.id}-${index}`}>
                          <span className="cg-activity-icon"><CheckCircle2 size={16} /></span>
                          <span className="cg-activity-copy">
                            <strong>{item.medication_name}</strong>
                            <small>{item.patient_name} · {dateTimeLabel(item.scheduled_for)}</small>
                          </span>
                          <Status value={item.status} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty icon={Activity} title="No recent dose history" detail="Recorded dose history will appear here when patients log medication activity." />
                  )}
                </section>
              </>
            )}

            {activePage === 'appointments' && (
              <section className="cg-panel">
                <div className="cg-panel-head">
                  <div><h2>Care appointments</h2><p>Upcoming scheduled appointments for assigned patients</p></div>
                  <CalendarDays size={19} />
                </div>
                {dashboard.appointments?.length ? dashboard.appointments.map((item) => (
                  <div className="cg-appointment-row" key={item.id}>
                    <span className="cg-calendar-icon"><CalendarDays size={18} /></span>
                    <div><strong>{item.doctor_name}</strong><small>{item.patient_name} · {item.specialty || 'Healthcare'} · {item.clinic_name}</small></div>
                    <time>{dateTimeLabel(item.appointment_datetime)}</time>
                  </div>
                )) : (
                  <Empty icon={CalendarDays} title="No upcoming appointments" detail="Appointments belonging to your assigned patients will appear here." />
                )}
              </section>
            )}

            {activePage === 'analytics' && (
              <AnalyticsPage
                caregiverMode
                patients={patients}
                selectedPatientProfileId={
                  selectedAnalyticsPatient?.profile_id ?? null
                }
                onPatientChange={setSelectedAnalyticsPatientProfileId}
              />
            )}

            <footer className="cg-footer">
              <span><ShieldCheck size={14} /> Read-only caregiver access</span>
              <button type="button" onClick={loadDashboard}><RefreshCw size={13} /> Refresh dashboard</button>
            </footer>
          </>
        )}
      </main>
    </DashboardLayout>
  )
}
