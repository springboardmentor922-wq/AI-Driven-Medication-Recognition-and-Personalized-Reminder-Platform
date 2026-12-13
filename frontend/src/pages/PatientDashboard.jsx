import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity, ArrowRight, BarChart3, BellRing, CalendarDays, CheckCircle2,
  Clock3, HeartPulse, LayoutDashboard, LoaderCircle, Pill,
  RefreshCw, ScanLine, ShieldCheck, Sparkles, UserRound,
  AlertCircle, CalendarCheck, CircleAlert,
  Settings2,
  MessagesSquare,
} from 'lucide-react'

import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import DashboardLayout from '../components/DashboardLayout'

const navItems = [
  { id: 'overview', label: 'My overview', icon: LayoutDashboard },
  { id: 'medications', label: 'My medications', icon: Pill },
  { id: 'recognition', label: 'Medicine scanner', icon: ScanLine },
  { id: 'schedules', label: 'Medication schedules', icon: Clock3 },
  { id: 'reminders', label: 'Reminders', icon: BellRing },
  { id: 'history', label: 'Medication history', icon: Activity },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'appointments', label: 'Appointments', icon: CalendarDays },
  { id: 'settings', label: 'Notification settings', icon: Settings2 },
]

function displayName(user) {
  const name = user?.full_name || user?.name || user?.email?.split('@')[0] || 'there'
  return name.trim().split(/\s+/)[0]
}

function formatDate() {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date())
}

function sameDay(value) {
  if (!value) return false
  const date = new Date(value)
  const today = new Date()

  return !Number.isNaN(date.getTime()) &&
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
}

function formatTime(value) {
  if (!value) return 'Time unavailable'
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return 'Time unavailable'

  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric', minute: '2-digit',
  }).format(date)
}


function formatActivityDate(value) {
  if (!value) return 'Date unavailable'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'

  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  }).format(date)
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function StatCard({ icon: Icon, label, value, note, tone }) {
  return (
    <article className={`pd-stat-card pd-stat-${tone}`}>
      <div className="pd-stat-heading">
        <span>{label}</span>
        <span className="pd-stat-icon"><Icon size={19} /></span>
      </div>
      <strong className="pd-stat-value">{value}</strong>
      <small>{note}</small>
    </article>
  )
}

function QuickLink({ icon: Icon, title, description, onClick }) {
  return (
    <button type="button" className="pd-quick-link" onClick={onClick}>
      <span className="pd-quick-icon"><Icon size={19} /></span>
      <span className="pd-quick-copy">
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <ArrowRight size={17} />
    </button>
  )
}

function StatusPill({ status }) {
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown'
  return <span className={`pd-status pd-status-${status}`}>{label}</span>
}

export default function PatientDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [activePage, setActivePage] = useState('overview')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('calendar')) setActivePage('settings')
  }, [])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [medications, setMedications] = useState([])
  const [schedules, setSchedules] = useState([])
  const [reminders, setReminders] = useState([])
  const [history, setHistory] = useState([])

  const name = displayName(user)

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      setLoadError('')

      const results = await Promise.allSettled([
        api.get('/api/medications/'),
        api.get('/api/schedules/'),
        api.get('/api/reminders/', { params: { limit: 100, offset: 0 } }),
        api.get('/api/history/', { params: { limit: 5, offset: 0 } }),
      ])

      if (!active) return

      const failures = []

      if (results[0].status === 'fulfilled') {
        setMedications(Array.isArray(results[0].value.data) ? results[0].value.data : [])
      } else {
        failures.push('medications')
      }

      if (results[1].status === 'fulfilled') {
        setSchedules(Array.isArray(results[1].value.data) ? results[1].value.data : [])
      } else {
        failures.push('schedules')
      }

      if (results[2].status === 'fulfilled') {
        setReminders(Array.isArray(results[2].value.data) ? results[2].value.data : [])
      } else {
        failures.push('reminders')
      }

      if (results[3].status === 'fulfilled') {
        setHistory(Array.isArray(results[3].value.data?.items) ? results[3].value.data.items : [])
      } else {
        failures.push('history')
      }

      if (failures.length === 4) {
        setLoadError('We could not connect to your dashboard data. Please check that the backend is running and try again.')
      } else if (failures.length > 0) {
        setLoadError(`Some dashboard information could not be loaded: ${failures.join(', ')}. Other available information is still shown.`)
      }

      setLoading(false)
      setRefreshing(false)
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [reloadKey])

  const activeMedications = useMemo(
    () => medications.filter(item => item.is_active !== false),
    [medications]
  )

  const activeSchedules = useMemo(
    () => schedules.filter(item => item.is_active !== false),
    [schedules]
  )

  const todayReminders = useMemo(
    () => reminders
      .filter(item => sameDay(item.scheduled_for))
      .sort((a, b) => new Date(a.scheduled_for) - new Date(b.scheduled_for)),
    [reminders]
  )

  const todayCounts = useMemo(() => ({
    total: todayReminders.length,
    taken: todayReminders.filter(item => item.status === 'taken').length,
    pending: todayReminders.filter(item => ['pending', 'snoozed'].includes(item.status)).length,
    missed: todayReminders.filter(item => item.status === 'missed').length,
  }), [todayReminders])

  const progress = todayCounts.total
    ? Math.round((todayCounts.taken / todayCounts.total) * 100)
    : 0

  const medicationLookup = useMemo(() => {
    const lookup = {}
    medications.forEach(item => { lookup[item.id] = item })
    return lookup
  }, [medications])

  const nextReminders = useMemo(
    () => reminders
      .filter(item => ['pending', 'snoozed'].includes(item.status))
      .sort((a, b) => new Date(a.scheduled_for) - new Date(b.scheduled_for))
      .slice(0, 4),
    [reminders]
  )

  function handleNavigation(pageId) {
    if (pageId === 'health-profile') {
      navigate('/profile')
      return
    }
    setActivePage(pageId)
  }

  function refreshDashboard() {
    setRefreshing(true)
    setReloadKey(value => value + 1)
  }

  if (activePage !== 'overview') {
    const pages = {
      medications: 'medications',
      recognition: 'recognition',
      schedules: 'schedules',
      reminders: 'reminders',
      history: 'history',
      analytics: 'analytics',
      appointments: 'appointments',
      settings: 'settings',
    }

    // Feature pages are loaded below through the existing application routes.
    const pageId = pages[activePage]
    if (pageId) {
      return (
        <DashboardLayout
          roleLabel="Patient"
          navItems={navItems}
          activePage={activePage}
          onNavigate={handleNavigation}
        >
          <FeaturePage pageId={pageId} onNavigate={setActivePage} />
        </DashboardLayout>
      )
    }
  }

  return (
    <DashboardLayout
      roleLabel="Patient"
      navItems={navItems}
      activePage={activePage}
      onNavigate={handleNavigation}
    >
      <div className="pd-dashboard">
        <section className="pd-heading">
          <div>
            <span className="pd-eyebrow"><Sparkles size={14} /> YOUR PERSONAL HEALTH SPACE</span>
            <h1>{greeting()}, {name}.</h1>
            <p>Your medication routine, reminders and progress â€” all in one place.</p>
          </div>
          <div className="pd-heading-actions">
            <span className="pd-date"><CalendarDays size={15} />{formatDate()}</span>
            <button type="button" className="pd-refresh" onClick={refreshDashboard} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? 'pd-spin' : ''} />
              Refresh
            </button>
          </div>
        </section>

        <section className="pd-hero">
          <div className="pd-hero-content">
            <span className="pd-hero-kicker"><HeartPulse size={15} /> CARE, IN SYNC</span>
            <h2>Small steps.<br />A healthier routine.</h2>
            <p>Stay organized, keep track of your medication and make every dose count.</p>
            <button type="button" className="pd-hero-button" onClick={() => setActivePage('medications')}>
              View my medicines <ArrowRight size={16} />
            </button>
          </div>
          <div className="pd-hero-art" aria-hidden="true">
            <div className="pd-orbit pd-orbit-one" />
            <div className="pd-orbit pd-orbit-two" />
            <div className="pd-hero-heart"><HeartPulse size={68} strokeWidth={1.5} /></div>
            <span className="pd-floating-pill"><Pill size={21} /></span>
            <span className="pd-floating-check"><CheckCircle2 size={21} /></span>
          </div>
          <div className="pd-hero-bottom"><ShieldCheck size={15} /> Your personal patient workspace</div>
        </section>

        {loadError && (
          <div className="pd-alert" role="status">
            <AlertCircle size={17} />
            <span>{loadError}</span>
            <button type="button" onClick={refreshDashboard}>Retry</button>
          </div>
        )}

        <section className="pd-stats-section">
          <div className="pd-section-heading">
            <div><h2>Your health at a glance</h2><p>A live snapshot of your PillSync account.</p></div>
            {loading && <span className="pd-loading-label"><LoaderCircle size={15} className="pd-spin" /> Updating</span>}
          </div>

          <div className="pd-stats-grid">
            <StatCard icon={Pill} label="Active medicines" value={loading ? 'â€”' : activeMedications.length} note="In your medication list" tone="mint" />
            <StatCard icon={CalendarCheck} label="Active schedules" value={loading ? 'â€”' : activeSchedules.length} note="Medication reminder times" tone="blue" />
            <StatCard icon={Clock3} label="Pending today" value={loading ? 'â€”' : todayCounts.pending} note="Awaiting your action" tone="amber" />
            <StatCard icon={CheckCircle2} label="Taken today" value={loading ? 'â€”' : todayCounts.taken} note="Doses marked as taken" tone="green" />
          </div>
        </section>

        <div className="pd-main-grid">
          <section className="pd-panel pd-progress-panel">
            <div className="pd-panel-heading">
              <div><span className="pd-panel-kicker">DAILY OVERVIEW</span><h2>Today's medication progress</h2><p>Your recorded reminder activity for today.</p></div>
              <span className="pd-panel-symbol"><Activity size={20} /></span>
            </div>

            {loading ? (
              <div className="pd-inline-loading"><LoaderCircle size={20} className="pd-spin" /> Loading today's progress...</div>
            ) : todayCounts.total === 0 ? (
              <div className="pd-empty">
                <span><CalendarDays size={22} /></span>
                <strong>No reminders recorded for today</strong>
                <p>When reminders are generated for today's schedules, your progress will appear here.</p>
                <button type="button" onClick={() => setActivePage('schedules')}>View schedules <ArrowRight size={15} /></button>
              </div>
            ) : (
              <>
                <div className="pd-progress-overview">
                  <div><strong>{progress}%</strong><span>completed</span></div>
                  <div className="pd-progress-track"><span style={{ width: `${progress}%` }} /></div>
                </div>
                <div className="pd-progress-legend">
                  <span><i className="pd-dot pd-dot-taken" /> {todayCounts.taken} taken</span>
                  <span><i className="pd-dot pd-dot-pending" /> {todayCounts.pending} pending</span>
                  <span><i className="pd-dot pd-dot-missed" /> {todayCounts.missed} missed</span>
                </div>
                <button type="button" className="pd-text-link" onClick={() => setActivePage('reminders')}>Open reminder centre <ArrowRight size={15} /></button>
              </>
            )}
          </section>

          <section className="pd-panel pd-upcoming-panel">
            <div className="pd-panel-heading">
              <div><span className="pd-panel-kicker">STAY ON TRACK</span><h2>Upcoming reminders</h2><p>Your next pending medication reminders.</p></div>
              <span className="pd-panel-symbol pd-symbol-blue"><BellRing size={20} /></span>
            </div>

            {loading ? (
              <div className="pd-inline-loading"><LoaderCircle size={20} className="pd-spin" /> Loading reminders...</div>
            ) : nextReminders.length === 0 ? (
              <div className="pd-empty pd-empty-compact">
                <span><CheckCircle2 size={22} /></span>
                <strong>You're all caught up</strong>
                <p>No pending or snoozed reminders are currently available.</p>
              </div>
            ) : (
              <div className="pd-upcoming-list">
                {nextReminders.map(reminder => {
                  const medicine = medicationLookup[reminder.medication_id]
                  return (
                    <article className="pd-upcoming-item" key={reminder.id}>
                      <span className="pd-upcoming-icon"><Pill size={17} /></span>
                      <div className="pd-upcoming-copy">
                        <strong>{medicine?.name || `Medicine #${reminder.medication_id}`}</strong>
                        <small>{formatTime(reminder.scheduled_for)} Â· {sameDay(reminder.scheduled_for) ? 'Today' : formatActivityDate(reminder.scheduled_for)}</small>
                      </div>
                      <StatusPill status={reminder.status} />
                    </article>
                  )
                })}
              </div>
            )}
            <button type="button" className="pd-text-link" onClick={() => setActivePage('reminders')}>View all reminders <ArrowRight size={15} /></button>
          </section>
        </div>

        <div className="pd-bottom-grid">
          <section className="pd-panel">
            <div className="pd-panel-heading">
              <div><span className="pd-panel-kicker">YOUR MEDICINES</span><h2>Medication snapshot</h2><p>Your currently active medication list.</p></div>
              <span className="pd-panel-symbol"><Pill size={20} /></span>
            </div>
            {loading ? (
              <div className="pd-inline-loading"><LoaderCircle size={20} className="pd-spin" /> Loading medicines...</div>
            ) : activeMedications.length === 0 ? (
              <div className="pd-empty pd-empty-compact">
                <span><Pill size={22} /></span>
                <strong>Your medicine list is empty</strong>
                <p>Add your medicines to begin organizing your routine.</p>
              </div>
            ) : (
              <div className="pd-medicine-list">
                {activeMedications.slice(0, 4).map(medicine => (
                  <article className="pd-medicine-item" key={medicine.id}>
                    <span className="pd-medicine-icon"><Pill size={18} /></span>
                    <div><strong>{medicine.name}</strong><small>{medicine.dosage || medicine.strength || 'Dosage not specified'}</small></div>
                    <span className="pd-active-label">Active</span>
                  </article>
                ))}
              </div>
            )}
            <button type="button" className="pd-text-link" onClick={() => setActivePage('medications')}>Manage medicines <ArrowRight size={15} /></button>
          </section>

          <section className="pd-panel">
            <div className="pd-panel-heading">
              <div><span className="pd-panel-kicker">RECENT ACTIVITY</span><h2>Your medication journey</h2><p>Recently recorded dose history.</p></div>
              <span className="pd-panel-symbol pd-symbol-violet"><Activity size={20} /></span>
            </div>
            {loading ? (
              <div className="pd-inline-loading"><LoaderCircle size={20} className="pd-spin" /> Loading activity...</div>
            ) : history.length === 0 ? (
              <div className="pd-empty pd-empty-compact">
                <span><Clock3 size={22} /></span>
                <strong>No recent dose activity</strong>
                <p>Your dose records will appear here as reminders are generated and updated.</p>
              </div>
            ) : (
              <div className="pd-activity-list">
                {history.slice(0, 4).map(item => (
                  <article className="pd-activity-item" key={item.id}>
                    <span className={`pd-activity-icon pd-activity-${item.status}`} >
                      {item.status === 'taken' ? <CheckCircle2 size={17} /> : item.status === 'missed' ? <CircleAlert size={17} /> : <Clock3 size={17} />}
                    </span>
                    <div><strong>{item.medication_name || `Medicine #${item.medication_id}`}</strong><small>{formatActivityDate(item.scheduled_for)}</small></div>
                    <StatusPill status={item.status} />
                  </article>
                ))}
              </div>
            )}
            <button type="button" className="pd-text-link" onClick={() => setActivePage('history')}>View medication history <ArrowRight size={15} /></button>
          </section>
        </div>

        <section className="pd-quick-section">
          <div className="pd-section-heading"><div><h2>Quick access</h2><p>Jump straight into your health workspace.</p></div></div>
          <div className="pd-quick-grid">
            <QuickLink icon={Pill} title="My medications" description="Manage your medicine list" onClick={() => setActivePage('medications')} />
            <QuickLink icon={Clock3} title="Schedules" description="Organize your reminder times" onClick={() => setActivePage('schedules')} />
            <QuickLink icon={BellRing} title="Reminders" description="Review and record your doses" onClick={() => setActivePage('reminders')} />
            <QuickLink icon={Sparkles} title="AI Assistant" description="Ask questions about your medication" onClick={() => navigate('/ai-assistant')} />
            <QuickLink icon={UserRound} title="Health profile" description="View your personal details" onClick={() => navigate('/profile')} />
            <QuickLink icon={MessagesSquare} title="Care Chat" description="Message your connected caregivers" onClick={() => navigate('/care-chat')} />
          </div>
        </section>

        <div className="pd-footer-note"><ShieldCheck size={17} /><span>PillSync helps you organize and record your medication routine. It does not prescribe medicines or replace professional medical advice.</span></div>
      </div>
    </DashboardLayout>
  )
}

function FeaturePage({ pageId, onNavigate }) {
  // Imported lazily at module level below to preserve the existing feature components.
  const pages = {
    medications: <MedicationManager />,
    recognition: <MedicationRecognition onGoToMedicines={() => onNavigate('medications')} />,
    schedules: <ScheduleManager />,
    reminders: <ReminderCenter />,
    history: <HistoryCenter />,
    analytics: <AnalyticsPage />,
    appointments: <AppointmentManager />,
    settings: <NotificationSettings />,
  }

  return pages[pageId] || null
}

import ReminderCenter from './ReminderCenter'
import MedicationManager from './MedicationManager'
import ScheduleManager from './ScheduleManager'
import AppointmentManager from './AppointmentManager'
import MedicationRecognition from './MedicationRecognition'
import HistoryCenter from './HistoryCenter'

import NotificationSettings from './NotificationSettings'
import AnalyticsPage from './AnalyticsPage'
