import { useEffect, useMemo, useState } from 'react'
import { Activity, AlertTriangle, ArrowRight, BellRing, CalendarDays, CheckCircle2, Clock3, Package, Pill, Search, ShieldCheck, UsersRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { getMyCaregiverDashboard } from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { MetricCard, PageHeading, Panel, StatusBadge } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import './caregiver-workspace.css'

const EMPTY = []
const pageInfo = {
  '/caregiver/patients': ['My Patients', 'Your current patient assignments and care plans.'],
  '/caregiver/medications': ['Medication Management', 'Review medicines, dosage, stock and active schedules for assigned patients.'],
  '/caregiver/reminders': ['Medication Reminders', 'Review upcoming, completed and missed doses reported by assigned patients.'],
  '/caregiver/refills': ['Refill Management', 'Track estimated medicine supply and refill alerts across your patients.'],
  '/caregiver/analytics': ['Adherence Analytics', 'A patient wise view of today’s recorded medication adherence.'],
  '/caregiver/notifications': ['Notifications', 'Missed dose and low stock alerts that may need your attention.'],
  '/caregiver/calendar': ['Calendar', 'Today’s medication schedule across your assigned patients.'],
}
const fmtTime = (value) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value))
const fmtDays = (value) => value < 1 ? 'Less than 1 day' : `${Math.ceil(value)} ${Math.ceil(value) === 1 ? 'day' : 'days'} remaining`
const initials = (name = '') => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

function CaregiverWorkspacePage() {
  const { token, user } = useAuth()
  const { pathname } = useLocation()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const [retry, setRetry] = useState(0)
  const [date] = useState(() => new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()))

  useEffect(() => {
    let live = true
    getMyCaregiverDashboard(token).then((result) => { if (live) setData(result) })
      .catch((err) => { if (live) setError(err.message || 'Unable to load caregiver information.') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [token, retry])

  const patients = data?.patients ?? EMPTY
  const doses = data?.today_schedules ?? EMPTY
  const refills = data?.refill_alerts ?? EMPTY
  const summary = data?.summary
  const missed = doses.filter((dose) => dose.status === 'missed')
  const completed = (summary?.doses_taken_today ?? 0) + (summary?.missed_doses_today ?? 0)
  const adherence = completed ? Math.round((summary.doses_taken_today / completed) * 100) : null
  const title = pageInfo[pathname]?.[0]
  const subtitle = pageInfo[pathname]?.[1]
  const filteredPatients = useMemo(() => patients.filter((patient) => `${patient.full_name} ${patient.conditions.map((c) => c.name).join(' ')} ${patient.medicines.map((medicine) => medicine.medicine_name).join(' ')}`.toLowerCase().includes(query.toLowerCase())), [patients, query])
  const filteredDoses = doses.filter((dose) => (filter === 'all' || dose.status === filter) && `${dose.patient_name} ${dose.medicine_name}`.toLowerCase().includes(query.toLowerCase()))
  const filteredRefills = refills.filter((item) => `${item.patient_name} ${item.medicine_name}`.toLowerCase().includes(query.toLowerCase()))

  function patientCard(patient) {
    const activeMeds = patient.medicines.filter((medicine) => medicine.is_active)
    const personDoses = doses.filter((dose) => dose.patient_id === patient.patient_id)
    const taken = personDoses.filter((dose) => dose.status === 'taken').length
    const eligible = personDoses.filter((dose) => ['taken', 'missed'].includes(dose.status)).length
    return <article className="cw-patient-card" key={patient.patient_id}>
      <div className="cw-person"><span className="cw-avatar">{initials(patient.full_name)}</span><div><h3>{patient.full_name}</h3><p>{patient.age == null ? 'Age not provided' : `${patient.age} years`} · {patient.conditions.length} recorded conditions</p></div></div>
      <div className="cw-patient-stats"><span><Pill size={15}/>{activeMeds.length} active medicines</span><span><Activity size={15}/>{eligible ? `${Math.round(taken / eligible * 100)}% adherence today` : 'No completed doses yet'}</span></div>
      {patient.conditions.length > 0 && <div className="cw-tags">{patient.conditions.map((condition) => <span key={condition.id}>{condition.name}</span>)}</div>}
      <button className="cw-link-button" onClick={() => setSelected(selected === patient.patient_id ? null : patient.patient_id)} type="button">{selected === patient.patient_id ? 'Close care details' : 'View patient details'} <ArrowRight size={15}/></button>
      {selected === patient.patient_id && <div className="cw-expanded"><h4>Medication and schedule summary</h4>{activeMeds.length ? activeMeds.map((medicine) => <div className="cw-data-row" key={medicine.id}><span><strong>{medicine.medicine_name}</strong><small>{medicine.dosage} · {medicine.available_quantity ?? medicine.total_quantity} {medicine.quantity_unit || 'units'} available</small></span><StatusBadge tone={['running_low','refill_required','out_of_stock'].includes(medicine.refill_status) ? 'orange' : 'green'}>{medicine.refill_status.replaceAll('_', ' ')}</StatusBadge></div>) : <p className="cw-muted">No active medicines recorded.</p>}</div>}
    </article>
  }

  function doseRows(rows) { return rows.length ? <div className="cw-list">{rows.map((dose) => <div className="cw-data-row" key={dose.id}><span className="cw-dose-icon"><Pill size={17}/></span><span className="cw-grow"><strong>{dose.medicine_name}</strong><small>{dose.patient_name} · {dose.dosage}</small></span><span className="cw-time"><Clock3 size={14}/>{fmtTime(dose.scheduled_at)}</span><StatusBadge tone={dose.status === 'taken' ? 'green' : dose.status === 'missed' ? 'orange' : 'blue'}>{dose.status}</StatusBadge></div>)}</div> : <div className="cw-empty"><CalendarDays/><strong>No matching medication events</strong><span>There is no data for this view yet.</span></div> }

  return <DashboardLayout role="caregiver" dueReminderCount={missed.length + refills.length}>
    <div className="cw-page">
      <PageHeading eyebrow={date} title={title || `Good day, ${user.full_name.split(' ')[0]}`} description={subtitle || 'Here is the latest medication and care activity for your assigned patients.'} action={pathname === '/caregiver' ? <Link className="button" to="/caregiver/patients"><UsersRound size={16}/> View patients</Link> : undefined}/>
      {error && <Notice variant="error">{error} <button className="cw-retry" onClick={() => { setLoading(true); setError(''); setRetry((n) => n + 1) }} type="button">Retry</button></Notice>}
      {loading ? <div className="cw-loading" aria-live="polite">Loading your assigned care data…</div> : !data && !error ? <div className="cw-empty"><ShieldCheck/><strong>No caregiver data available</strong><span>Try again shortly.</span></div> : <>
        {pathname === '/caregiver' && <>
          <div className="metrics-grid cw-metrics"><MetricCard label="Assigned patients" value={summary?.assigned_patients ?? 0} detail="Active care assignments" icon={UsersRound} tone="blue"/><MetricCard label="Doses taken" value={summary?.doses_taken_today ?? 0} detail="Confirmed today" icon={CheckCircle2} tone="green"/><MetricCard label="Missed doses" value={summary?.missed_doses_today ?? 0} detail="Need follow up" icon={Clock3} tone="orange"/><MetricCard label="Refill alerts" value={summary?.refill_alerts ?? 0} detail="Estimated low supply" icon={Package} tone="purple"/></div>
          <div className="cw-grid"><Panel title="Today’s medication schedule" subtitle="A live view across assigned patients." action={<Link className="cw-panel-link" to="/caregiver/reminders">All reminders <ArrowRight size={14}/></Link>}>{doseRows(doses.slice(0, 6))}</Panel><Panel title="Adherence today" subtitle="Confirmed taken doses among completed doses."><div className="cw-adherence"><div className="cw-ring" style={{'--value': `${adherence ?? 0}%`}}><strong>{adherence == null ? '—' : `${adherence}%`}</strong><small>adherence</small></div><div><p><i className="cw-dot taken"/>Taken <b>{summary?.doses_taken_today ?? 0}</b></p><p><i className="cw-dot missed"/>Missed <b>{summary?.missed_doses_today ?? 0}</b></p><p><i className="cw-dot upcoming"/>Upcoming <b>{Math.max(0, (summary?.total_doses_today ?? 0) - completed)}</b></p></div></div><Link className="cw-panel-link" to="/caregiver/analytics">See patient analytics <ArrowRight size={14}/></Link></Panel></div>
          <div className="cw-grid"><Panel title="Patients needing attention" subtitle="Missed doses or medicines with low supply.">{missed.length + refills.length ? <div className="cw-list">{[...missed.slice(0, 3).map((dose) => ({kind:'missed', title:`${dose.medicine_name} was missed`, detail:`${dose.patient_name} · ${fmtTime(dose.scheduled_at)}`})), ...refills.slice(0, 3).map((item) => ({kind:'refill', title:`Refill ${item.medicine_name}`, detail:`${item.patient_name} · ${fmtDays(item.remaining_days)}`}))].map((alert, i) => <div className="cw-alert" key={`${alert.kind}-${i}`}><span className={`cw-alert-icon ${alert.kind}`}><AlertTriangle size={17}/></span><span><strong>{alert.title}</strong><small>{alert.detail}</small></span></div>)}</div> : <div className="cw-empty compact"><CheckCircle2/><strong>All clear</strong><span>No active alerts right now.</span></div>}<Link className="cw-panel-link" to="/caregiver/notifications">Open notifications <ArrowRight size={14}/></Link></Panel><Panel title="Your patients" subtitle="Quick access to current assignments.">{patients.length ? patients.slice(0, 4).map((patient) => <div className="cw-patient-line" key={patient.patient_id}><span className="cw-avatar small">{initials(patient.full_name)}</span><strong>{patient.full_name}</strong><Link aria-label={`View ${patient.full_name}`} to="/caregiver/patients"><ArrowRight size={16}/></Link></div>) : <div className="cw-empty compact"><UsersRound/><strong>No assigned patients</strong></div>}<Link className="cw-panel-link" to="/caregiver/patients">Manage patients <ArrowRight size={14}/></Link></Panel></div>
        </>}
        {pathname === '/caregiver/patients' && <><div className="cw-toolbar"><label><Search size={17}/><input placeholder="Search patients or conditions" value={query} onChange={(event) => setQuery(event.target.value)}/></label><span>{filteredPatients.length} patients</span></div><div className="cw-patient-grid">{filteredPatients.map(patientCard)}{filteredPatients.length === 0 && <div className="cw-empty"><UsersRound/><strong>No patients found</strong><span>Try a different search.</span></div>}</div></>}
        {pathname === '/caregiver/medications' && <><div className="cw-toolbar"><label><Search size={17}/><input placeholder="Search patients or medicines" value={query} onChange={(event) => setQuery(event.target.value)}/></label><span>{patients.reduce((total, patient) => total + patient.medicines.length, 0)} medicines</span></div><div className="cw-patient-grid">{filteredPatients.map((patient) => <Panel key={patient.patient_id} title={patient.full_name} subtitle="Medication details from the current care plan.">{patient.medicines.length ? patient.medicines.map((medicine) => <div className="cw-data-row" key={medicine.id}><span className="cw-dose-icon"><Pill size={17}/></span><span className="cw-grow"><strong>{medicine.medicine_name}</strong><small>{medicine.dosage} · {medicine.available_quantity ?? medicine.total_quantity} {medicine.quantity_unit || 'units'} · {medicine.is_active ? 'Active' : 'Inactive'}</small></span><StatusBadge tone={['running_low','refill_required','out_of_stock'].includes(medicine.refill_status) ? 'orange' : 'green'}>{medicine.refill_status.replaceAll('_',' ')}</StatusBadge></div>) : <p className="cw-muted">No medicine records.</p>}</Panel>)}</div></>}
        {['/caregiver/reminders','/caregiver/calendar'].includes(pathname) && <><div className="cw-toolbar"><div className="cw-tabs">{['all','pending','taken','missed'].map((item) => <button className={filter === item ? 'active' : ''} key={item} onClick={() => setFilter(item)} type="button">{item[0].toUpperCase()+item.slice(1)}</button>)}</div><span>{date}</span></div>{doseRows(filteredDoses)}</>}
        {pathname === '/caregiver/refills' && <><div className="cw-toolbar"><label><Search size={17}/><input placeholder="Search medicines or patients" value={query} onChange={(event) => setQuery(event.target.value)}/></label><span>{filteredRefills.length} refill alerts</span></div>{filteredRefills.length ? <div className="cw-list">{filteredRefills.map((item) => <div className="cw-data-row" key={`${item.patient_id}-${item.medicine_id}`}><span className="cw-dose-icon refill"><Package size={17}/></span><span className="cw-grow"><strong>{item.medicine_name}</strong><small>{item.patient_name} · Estimated empty {new Date(`${item.estimated_depletion_date}T00:00:00`).toLocaleDateString()}</small></span><StatusBadge tone="orange">{fmtDays(item.remaining_days)}</StatusBadge></div>)}</div> : <div className="cw-empty"><Package/><strong>No refill alerts</strong><span>No low stock estimates are available.</span></div>}</>}
        {pathname === '/caregiver/analytics' && <><div className="metrics-grid cw-metrics"><MetricCard label="Taken today" value={summary?.doses_taken_today ?? 0} icon={CheckCircle2} tone="green"/><MetricCard label="Missed today" value={summary?.missed_doses_today ?? 0} icon={Clock3} tone="orange"/><MetricCard label="Overall today" value={adherence == null ? '—' : `${adherence}%`} detail="Across completed doses" icon={Activity} tone="purple"/></div><div className="cw-patient-grid">{patients.map((patient) => { const rows = doses.filter((dose) => dose.patient_id === patient.patient_id); const done = rows.filter((dose) => ['taken','missed'].includes(dose.status)); const percent = done.length ? Math.round(rows.filter((dose) => dose.status === 'taken').length / done.length * 100) : null; return <Panel key={patient.patient_id} title={patient.full_name} subtitle={`${rows.filter((dose) => dose.status === 'taken').length} taken · ${rows.filter((dose) => dose.status === 'missed').length} missed`}><div className="cw-progress"><span style={{width:`${percent ?? 0}%`}}/></div><strong className="cw-percent">{percent == null ? 'No completed doses' : `${percent}% adherence today`}</strong></Panel> })}</div></>}
        {pathname === '/caregiver/notifications' && (missed.length || refills.length ? <div className="cw-list">{missed.map((dose) => <div className="cw-data-row" key={`missed-${dose.id}`}><span className="cw-alert-icon missed"><AlertTriangle size={17}/></span><span className="cw-grow"><strong>{dose.medicine_name} missed</strong><small>{dose.patient_name} · {fmtTime(dose.scheduled_at)}</small></span><StatusBadge tone="orange">Missed dose</StatusBadge></div>)}{refills.map((item) => <div className="cw-data-row" key={`refill-${item.patient_id}-${item.medicine_id}`}><span className="cw-alert-icon refill"><Package size={17}/></span><span className="cw-grow"><strong>{item.medicine_name} refill needed</strong><small>{item.patient_name} · {fmtDays(item.remaining_days)}</small></span><StatusBadge tone="orange">Low stock</StatusBadge></div>)}</div> : <div className="cw-empty"><BellRing/><strong>No notifications</strong><span>Alerts will appear here when patient data needs attention.</span></div>)}
      </>}
    </div>
  </DashboardLayout>
}
export default CaregiverWorkspacePage
