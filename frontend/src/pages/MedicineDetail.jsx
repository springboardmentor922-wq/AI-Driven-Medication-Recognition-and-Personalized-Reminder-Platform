import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import api, { errorMessage } from '../api'
import { Alert, Button, Card, Chip, STATUS_LABEL, STATUS_TONE, fmtTime } from '../components/ui'

const row = (k, v) => (
  <div className="flex justify-between gap-4 border-t border-line py-3 text-[15px] first:border-0"><span className="text-muted">{k}</span><b className="text-right capitalize">{v || 'Not added'}</b></div>
)

export default function MedicineDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [m, setM] = useState(null)
  const [schedules, setSchedules] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.get(`/medicines/${id}`), api.get('/schedules', { params: { medicine_id: id } })])
      .then(([a, b]) => { setM(a.data); setSchedules(b.data) })
      .catch((e) => setError(errorMessage(e)))
  }, [id])

  const remove = async () => {
    if (!window.confirm(`Delete ${m.name}? This cannot be undone.`)) return
    try { await api.delete(`/medicines/${id}`); navigate('/patient/medicines') } catch (e) { setError(errorMessage(e)) }
  }
  const toggleStatus = async () => {
    const next = m.status === 'active' ? 'discontinued' : 'active'
    try {
      const { data } = await api.put(`/medicines/${id}`, { ...m, health_condition: m.health_condition, status: next })
      setM(data)
    } catch (e) { setError(errorMessage(e)) }
  }

  if (!m) return error ? <Alert>{error}</Alert> : <p className="text-muted">Loading…</p>
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Link to="/patient/medicines" className="text-sm font-bold text-brand">&larr; All medicines</Link>
      {location.state?.saved && <Alert kind="ok">{location.state.saved}</Alert>}
      <Alert>{error}</Alert>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{m.name}</h1>
          <p className="text-[15px] capitalize text-muted">{m.medicine_type} &middot; {m.dosage}</p>
        </div>
        <Chip tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Chip>
      </header>
      <Card title="Details">
        {row('Frequency', `${m.frequency}x a day`)}{row('Quantity', m.total_quantity)}{row('Health condition', m.health_condition)}
        {row('Start date', m.start_date)}{row('End date', m.end_date)}{row('Instructions', m.instructions)}
      </Card>
      <Card title="Schedule">
        {!schedules.length && <p className="text-sm text-muted">No schedule yet. Without one, you will not get reminders.</p>}
        {schedules.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3 first:border-0">
            <span className="text-[15px]"><b>{s.times.map(fmtTime).join(', ')}</b> &middot; {s.dose_amount}</span>
            <Chip tone={s.is_active ? 'ok' : 'neutral'}>{s.is_active ? 'Active' : 'Paused'}</Chip>
          </div>
        ))}
        <Link to={`/patient/schedule?medicine=${m.id}`} className="mt-3 inline-block text-sm font-bold text-brand">{schedules.length ? 'Manage schedule' : 'Set up schedule'} &rarr;</Link>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Link to={`/patient/medicines/${id}/edit`} className="inline-flex h-12 items-center rounded-xl bg-brand px-6 text-[15px] font-bold text-white hover:bg-brand-dark">Edit</Link>
        <Button variant="secondary" onClick={toggleStatus}>{m.status === 'active' ? 'Mark as discontinued' : 'Mark as active'}</Button>
        <Button variant="secondary" onClick={remove} className="!border-[#f9c0bb] !text-[#b42318]">Delete</Button>
      </div>
    </div>
  )
}
