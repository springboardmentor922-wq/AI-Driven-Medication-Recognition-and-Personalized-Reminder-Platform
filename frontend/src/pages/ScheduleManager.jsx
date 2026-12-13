import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, BellRing, CalendarDays, Check, Clock3, Edit3,
  LoaderCircle, Plus, RefreshCw, ShieldCheck, Archive, X
} from 'lucide-react'
import api from '../services/api'
import './ScheduleManager.css'

const WEEKDAYS = [
  { value: 0, label: 'Mon', full: 'Monday' },
  { value: 1, label: 'Tue', full: 'Tuesday' },
  { value: 2, label: 'Wed', full: 'Wednesday' },
  { value: 3, label: 'Thu', full: 'Thursday' },
  { value: 4, label: 'Fri', full: 'Friday' },
  { value: 5, label: 'Sat', full: 'Saturday' },
  { value: 6, label: 'Sun', full: 'Sunday' },
]
const today = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}
const browserTimezone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata' }
  catch { return 'Asia/Kolkata' }
}
const blank = (medicine) => ({
  medication_id: medicine ? String(medicine.id) : '',
  dosage: medicine?.dosage || '',
  frequency_type: 'daily',
  weekdays: [],
  reminder_time: '08:00',
  start_date: medicine?.start_date || today(),
  end_date: medicine?.end_date || '',
  timezone: browserTimezone(),
  instructions: '',
  is_active: true,
})
const errorText = (e) => {
  const d = e?.response?.data?.detail
  return typeof d === 'string' ? d : Array.isArray(d) ? d.map(x => x.msg).join(', ') : e?.message || 'Something went wrong. Please try again.'
}
const dateText = (v) => v ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${v}T00:00:00`)) : 'No end date'
const timeText = (v) => {
  if (!v) return 'Time unavailable'
  const [h, m] = v.split(':')
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
const weekdaysText = (days) => (days || []).map(n => WEEKDAYS.find(d => d.value === n)?.full).filter(Boolean).join(', ')

function ScheduleForm({ item, medicines, saving, close, save }) {
  const initialMedicine = medicines.find(m => m.id === item?.medication_id) || medicines[0]
  const [form, setForm] = useState(item ? {
    ...item,
    medication_id: String(item.medication_id),
    reminder_time: (item.reminder_time || '08:00').slice(0, 5),
    start_date: item.start_date,
    end_date: item.end_date || '',
    weekdays: item.weekdays || [],
  } : blank(initialMedicine))
  const [error, setError] = useState('')
  const selectedMedicine = medicines.find(m => String(m.id) === String(form.medication_id))
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }))

  function chooseMedicine(id) {
    const medicine = medicines.find(m => String(m.id) === String(id))
    setForm(old => ({
      ...old,
      medication_id: id,
      dosage: medicine?.dosage || old.dosage,
      start_date: medicine?.start_date || old.start_date,
      end_date: medicine?.end_date || old.end_date,
    }))
  }
  function toggleDay(day) {
    set('weekdays', form.weekdays.includes(day)
      ? form.weekdays.filter(x => x !== day)
      : [...form.weekdays, day].sort((a, b) => a - b))
  }
  function submit(e) {
    e.preventDefault()
    setError('')
    if (!selectedMedicine) { setError('Choose an active medicine.'); return }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.reminder_time)) {
      setError('Enter time in 24-hour HH:MM format, e.g. 08:00 or 20:30.')
      return
    }
    if (form.frequency_type === 'selected_days' && form.weekdays.length === 0) { setError('Choose at least one weekday.'); return }
    if (form.end_date && form.end_date < form.start_date) { setError('End date cannot be earlier than start date.'); return }
    if (selectedMedicine.start_date && form.start_date < selectedMedicine.start_date) { setError('Schedule cannot start before the medicine start date.'); return }
    if (selectedMedicine.end_date && (!form.end_date || form.end_date > selectedMedicine.end_date)) { setError('Schedule must end on or before the medicine end date.'); return }
    save({
      medication_id: Number(form.medication_id),
      dosage: form.dosage.trim(),
      frequency_type: form.frequency_type,
      weekdays: form.frequency_type === 'daily' ? [] : form.weekdays,
      reminder_time: form.reminder_time,
      start_date: form.start_date,
      end_date: form.end_date || null,
      timezone: form.timezone.trim(),
      instructions: form.instructions?.trim() || null,
      ...(item ? { is_active: Boolean(form.is_active) } : {}),
    })
  }

  return <div className="sm-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !saving) close() }}>
    <section className="sm-dialog" role="dialog" aria-modal="true" aria-labelledby="sm-dialog-title">
      <header className="sm-dialog-head">
        <div><span className="sm-kicker">PERSONALIZED MEDICATION ROUTINE</span><h2 id="sm-dialog-title">{item ? 'Edit schedule' : 'Create schedule'}</h2><p>Set one reminder time for this schedule. Add another schedule for an additional daily dose time.</p></div>
        <button type="button" className="sm-icon-btn" onClick={close} disabled={saving} aria-label="Close"><X size={19}/></button>
      </header>
      <form onSubmit={submit}>
        <div className="sm-form-grid">
          <label className="sm-field sm-wide">Medicine *<select required value={form.medication_id} disabled={Boolean(item)} onChange={e => chooseMedicine(e.target.value)}><option value="">Choose an active medicine</option>{medicines.map(m => <option key={m.id} value={m.id}>{m.name} Â· {m.dosage}</option>)}</select></label>
          <label className="sm-field">Dose for this time *<input required maxLength="100" value={form.dosage} onChange={e => set('dosage', e.target.value)} placeholder="e.g. 1 tablet"/></label>
          <label className="sm-field">Reminder time *<input required type="text" inputMode="numeric" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxLength={5} placeholder="HH:MM (24-hour)" value={form.reminder_time} onChange={e => set('reminder_time', e.target.value.replace(/[^0-9:]/g, '').slice(0, 5))}/></label>
          <div className="sm-field sm-wide"><span>Repeat *</span><div className="sm-segment"><button type="button" className={form.frequency_type === 'daily' ? 'selected' : ''} onClick={() => set('frequency_type', 'daily')}>Every day</button><button type="button" className={form.frequency_type === 'selected_days' ? 'selected' : ''} onClick={() => set('frequency_type', 'selected_days')}>Selected days</button></div></div>
          {form.frequency_type === 'selected_days' && <div className="sm-days sm-wide" aria-label="Choose weekdays">{WEEKDAYS.map(day => <button type="button" key={day.value} className={form.weekdays.includes(day.value) ? 'selected' : ''} onClick={() => toggleDay(day.value)} aria-pressed={form.weekdays.includes(day.value)}>{day.label}</button>)}</div>}
          <label className="sm-field">Start date *<input required type="date" min={selectedMedicine?.start_date || undefined} max={selectedMedicine?.end_date || undefined} value={form.start_date} onChange={e => set('start_date', e.target.value)}/></label>
          <label className="sm-field">End date<input type="date" min={form.start_date} max={selectedMedicine?.end_date || undefined} value={form.end_date || ''} onChange={e => set('end_date', e.target.value)}/></label>
          <label className="sm-field sm-wide">Timezone (IANA) *<input required maxLength="64" value={form.timezone} onChange={e => set('timezone', e.target.value)} placeholder="Asia/Kolkata"/><small>Use a valid IANA timezone, for example Asia/Kolkata.</small></label>
          <label className="sm-field sm-wide">Instructions<textarea rows="3" maxLength="500" value={form.instructions || ''} onChange={e => set('instructions', e.target.value)} placeholder="Optional notes from your prescription"/></label>
          {item && <label className="sm-active sm-wide"><input type="checkbox" checked={Boolean(form.is_active)} onChange={e => set('is_active', e.target.checked)}/> Schedule is active</label>}
        </div>
        {error && <p className="sm-error" role="alert">{error}</p>}
        <footer className="sm-form-actions"><button type="button" className="sm-btn sm-secondary" onClick={close} disabled={saving}>Cancel</button><button className="sm-btn sm-primary" disabled={saving || medicines.length === 0}>{saving ? <LoaderCircle className="sm-spin"/> : <Check size={16}/>} {saving ? 'Saving...' : item ? 'Save changes' : 'Create schedule'}</button></footer>
      </form>
    </section>
  </div>
}

export default function ScheduleManager() {
  const [medicines, setMedicines] = useState([])
  const [schedules, setSchedules] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState(null)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let alive = true
    Promise.all([api.get('/api/medications/'), api.get('/api/schedules/')])
      .then(([medicationResponse, scheduleResponse]) => {
        if (!alive) return
        setMedicines(Array.isArray(medicationResponse.data) ? medicationResponse.data : [])
        setSchedules(Array.isArray(scheduleResponse.data) ? scheduleResponse.data : [])
      })
      .catch(e => { if (alive) setLoadError(errorText(e)) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [refresh])

  const medicineById = useMemo(() => new Map(medicines.map(m => [m.id, m])), [medicines])
  const activeMedicines = useMemo(() => medicines.filter(m => m.is_active), [medicines])
  const counts = useMemo(() => ({
    total: schedules.length,
    active: schedules.filter(s => s.is_active).length,
    inactive: schedules.filter(s => !s.is_active).length,
  }), [schedules])
  const shown = useMemo(() => schedules.filter(s => {
    const medicine = medicineById.get(s.medication_id)
    const statusMatch = filter === 'all' || (filter === 'active' ? s.is_active : !s.is_active)
    const haystack = [medicine?.name, s.dosage, s.frequency_type, s.instructions, s.timezone, s.reminder_time].filter(Boolean).join(' ').toLowerCase()
    return statusMatch && haystack.includes(query.trim().toLowerCase())
  }).sort((a, b) => (a.reminder_time || '').localeCompare(b.reminder_time || '')), [schedules, medicineById, filter, query])

  const timeGroups = useMemo(() => {
    const definitions = [
      { key: 'morning', label: 'Morning', range: '05:00 – 11:59' },
      { key: 'afternoon', label: 'Afternoon', range: '12:00 – 16:59' },
      { key: 'night', label: 'Night', range: '17:00 – 04:59' },
    ]

    const groups = definitions.map(group => ({ ...group, items: [] }))

    shown.forEach(schedule => {
      const hour = Number(String(schedule.reminder_time || '').slice(0, 2))
      const index = hour >= 5 && hour < 12 ? 0
        : hour >= 12 && hour < 17 ? 1
        : 2

      groups[index].items.push(schedule)
    })

    return groups
  }, [shown])
  async function save(payload) {
    setSaving(true)
    setError('')
    try {
      if (editing) {
        const response = await api.put(`/api/schedules/${editing.id}`, payload)
        setSchedules(old => old.map(s => s.id === editing.id ? response.data : s))
      } else {
        const response = await api.post('/api/schedules/', payload)
        setSchedules(old => [...old, response.data].sort((a, b) => (a.reminder_time || '').localeCompare(b.reminder_time || '')))
      }
      setFormOpen(false)
      setEditing(null)
    } catch (e) { setError(errorText(e)) }
    finally { setSaving(false) }
  }
  async function toggle(schedule) {
    setBusy(schedule.id)
    setError('')
    try {
      const response = await api.put(`/api/schedules/${schedule.id}`, { is_active: !schedule.is_active })
      setSchedules(old => old.map(s => s.id === schedule.id ? response.data : s))
    } catch (e) { setError(errorText(e)) }
    finally { setBusy(null) }
  }
  async function remove(schedule) {
    const medicine = medicineById.get(schedule.medication_id)
    const ok = window.confirm(
      `Archive the ${timeText(schedule.reminder_time)} schedule for "${medicine?.name || 'this medicine'}"? The schedule and its reminder records will be retained. You can reactivate it later.`
    )
    if (!ok) return

    setBusy(schedule.id)
    setError('')
    try {
      await api.delete(`/api/schedules/${schedule.id}`)
      setSchedules(old => old.map(s =>
        s.id === schedule.id ? { ...s, is_active: false } : s
      ))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }
  function openEdit(schedule) {
    setEditing(schedule)
    setFormOpen(true)
    setError('')
  }

  return <section className="sm-page">
    <div className="sm-heading"><div><span className="sm-kicker"><CalendarDays size={14}/> YOUR PERSONAL MEDICATION ROUTINE</span><h1>Medication schedules</h1><p>Choose when each medicine reminder should appear.</p></div><button className="sm-btn sm-primary" onClick={() => { setEditing(null); setFormOpen(true); setError('') }} disabled={!activeMedicines.length}><Plus size={17}/> Create schedule</button></div>
    <div className="sm-note"><ShieldCheck size={17}/><span>Schedules use your selected timezone and the medicine's prescribed date range. PillSync records reminders; it does not prescribe doses. Each schedule represents one reminder time.</span></div>
    {error && <div className="sm-alert" role="alert"><AlertCircle size={17}/><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss"><X size={16}/></button></div>}
    <div className="sm-stats"><article><small>Total schedules</small><strong>{counts.total}</strong></article><article><small>Active</small><strong>{counts.active}</strong></article><article><small>Inactive</small><strong>{counts.inactive}</strong></article></div>
    <div className="sm-toolbar"><label className="sm-search"><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search medicine, dose or instructions..."/></label><label className="sm-filter"><span>Status</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All schedules</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label><button className="sm-refresh" type="button" onClick={() => setRefresh(x => x + 1)} disabled={loading}><RefreshCw size={15} className={loading ? 'sm-spin' : ''}/> Refresh</button></div>
    {loadError && <div className="sm-load-error"><AlertCircle size={19}/><div><strong>Unable to load schedules</strong><p>{loadError}</p><button onClick={() => setRefresh(x => x + 1)}>Try again</button></div></div>}
    {loading ? <div className="sm-state"><LoaderCircle className="sm-spin" size={25}/><strong>Loading your schedules...</strong></div>
      : !loadError && !medicines.some(m => m.is_active) && schedules.length === 0 ? <div className="sm-state"><span className="sm-empty-icon"><BellRing size={25}/></span><strong>Add an active medicine first</strong><p>Your schedules are linked to medicines in My Medicines.</p></div>
      : !loadError && shown.length === 0 ? <div className="sm-state"><span className="sm-empty-icon"><Clock3 size={25}/></span><strong>{schedules.length ? 'No matching schedules' : 'No schedules created yet'}</strong><p>{schedules.length ? 'Try another search or status filter.' : 'Create a schedule to set a reminder time for one of your active medicines.'}</p>{!schedules.length && activeMedicines.length > 0 && <button className="sm-btn sm-primary" onClick={() => { setEditing(null); setFormOpen(true) }}><Plus size={16}/> Create your first schedule</button>}</div>
      : !loadError && <div className="sm-time-groups">{timeGroups.map(group => <section className="sm-time-group" key={group.key}>
        <header className="sm-time-group-head">
          <div><h2>{group.label}</h2><span>{group.range}</span></div>
          <span className="sm-time-group-count">{group.items.length} {group.items.length === 1 ? 'schedule' : 'schedules'}</span>
        </header>
        <div className="sm-grid">{group.items.map(schedule => {
        const medicine = medicineById.get(schedule.medication_id)
        return <article className="sm-card" key={schedule.id} aria-busy={busy === schedule.id}>
          <div className="sm-card-top"><span className="sm-card-icon"><Clock3 size={20}/></span><span className={`sm-status ${schedule.is_active ? 'is-active' : ''}`}>{schedule.is_active ? 'Active' : 'Inactive'}</span></div>
          <h3>{medicine?.name || `Medicine #${schedule.medication_id}`}</h3><p className="sm-dose">{schedule.dosage}</p>
          <div className="sm-time"><strong>{timeText(schedule.reminder_time)}</strong><span>{schedule.timezone}</span></div>
          <div className="sm-details"><div><small>Repeat</small><strong>{schedule.frequency_type === 'daily' ? 'Every day' : weekdaysText(schedule.weekdays)}</strong></div><div><small>Date range</small><strong>{dateText(schedule.start_date)} – {dateText(schedule.end_date)}</strong></div></div>
          {schedule.instructions && <p className="sm-instructions">{schedule.instructions}</p>}
          <div className="sm-card-actions"><button onClick={() => openEdit(schedule)}><Edit3 size={14}/> Edit</button><button onClick={() => toggle(schedule)}><BellRing size={14}/> {schedule.is_active ? 'Deactivate' : 'Activate'}</button><button className="sm-delete" onClick={() => remove(schedule)} disabled={busy === schedule.id}><Archive size={14}/> Archive</button></div>
          {busy === schedule.id && <div className="sm-busy"><LoaderCircle className="sm-spin"/></div>}
        </article>
        })}</div>{group.items.length === 0 && <div className="sm-empty-group">No {group.label.toLowerCase()} schedules yet.</div>}</section>)}</div>}
    <div className="sm-footer-note"><ShieldCheck size={16}/><span>Changes are saved to your authenticated patient account. Turning a schedule off stops future generation from that schedule; it does not record a dose as taken.</span></div>
    {formOpen && <ScheduleForm key={editing?.id || 'new'} item={editing} medicines={editing ? medicines : activeMedicines} saving={saving} close={() => { if (!saving) { setFormOpen(false); setEditing(null) } }} save={save}/>}
  </section>
}
