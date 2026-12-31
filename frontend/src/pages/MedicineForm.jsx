import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { errorMessage } from '../api'
import { PageHeader, Alert, Button, Card, Field, Select, TextArea, todayStr } from '../components/ui'

const TYPES = ['tablet', 'capsule', 'syrup', 'injection', 'drops', 'inhaler', 'ointment', 'other']
const EMPTY = { name: '', medicine_type: 'tablet', dosage: '', total_quantity: 30, frequency: 1, health_condition: '', start_date: todayStr(), end_date: '', instructions: '', status: 'active' }

export default function MedicineForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState(id ? null : EMPTY)
  const [conditions, setConditions] = useState([])
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.get('/patients/me').then((r) => setConditions(r.data.conditions)).catch(() => {})
    if (id) {
      api.get(`/medicines/${id}`)
        .then(({ data }) => setForm({ ...data, health_condition: data.health_condition || '', end_date: data.end_date || '', instructions: data.instructions || '' }))
        .catch((e) => setError(errorMessage(e)))
    }
  }, [id])

  if (!form) return error ? <Alert>{error}</Alert> : <p className="text-muted">Loading…</p>
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const validate = () => {
    const e = {}
    if (!form.name.trim()) e.name = 'Enter the medicine name.'
    if (!form.dosage.trim()) e.dosage = 'Enter the dosage, for example 500 mg.'
    if (form.total_quantity === '' || Number(form.total_quantity) < 0) e.total_quantity = 'Enter the quantity you have.'
    if (form.end_date && form.end_date < form.start_date) e.end_date = 'End date cannot be before the start date.'
    return e
  }

  const submit = async (ev) => {
    ev.preventDefault()
    setError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    const body = {
      name: form.name.trim(), medicine_type: form.medicine_type, dosage: form.dosage.trim(),
      total_quantity: Number(form.total_quantity), frequency: Number(form.frequency),
      health_condition: form.health_condition || null, start_date: form.start_date, end_date: form.end_date || null,
      instructions: form.instructions || null, status: form.status,
    }
    try {
      const { data } = id ? await api.put(`/medicines/${id}`, body) : await api.post('/medicines', body)
      navigate(`/patient/medicines/${data.id}`, { state: { saved: id ? 'Medicine updated.' : 'Medicine added. Next, set up its schedule.' } })
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader eyebrow="Medicine details" title={id ? 'Edit medicine' : 'Add medicine'} subtitle="Enter the details exactly as your doctor prescribed." />
      <Card>
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <Alert>{error}</Alert>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="name" label="Medicine name" placeholder="e.g. Metformin" value={form.name} onChange={set('name')} error={errors.name} />
            <Select id="type" label="Medicine type" value={form.medicine_type} onChange={set('medicine_type')}>
              {TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
            </Select>
            <Field id="dosage" label="Dosage" placeholder="e.g. 500 mg" value={form.dosage} onChange={set('dosage')} error={errors.dosage} />
            <Field id="qty" type="number" min="0" label="Total quantity" hint="Tablets or units you have now" value={form.total_quantity} onChange={set('total_quantity')} error={errors.total_quantity} />
            <Select id="freq" label="Frequency" value={form.frequency} onChange={set('frequency')}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 1 ? 'Once a day' : `${n} times a day`}</option>)}
            </Select>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cond" className="text-sm font-semibold">Health condition (optional)</label>
              <input id="cond" list="conds" value={form.health_condition} onChange={set('health_condition')} placeholder="e.g. Diabetes"
                className="h-12 rounded-xl border-[1.5px] border-field bg-white px-3.5 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
              <datalist id="conds">{[...new Set([...['Blood Pressure', 'Diabetes', 'Thyroid', 'Antibiotics', 'Vitamins', 'Heart', 'Pain & Fever', 'Stomach', 'Allergy & Asthma'], ...conditions])].map((c) => <option key={c} value={c} />)}</datalist>
            </div>
            <Field id="start" type="date" label="Start date" value={form.start_date} onChange={set('start_date')} />
            <Field id="end" type="date" label="End date (optional)" value={form.end_date} onChange={set('end_date')} error={errors.end_date} />
          </div>
          <TextArea id="ins" label="Instructions (optional)" placeholder="e.g. Take after food" value={form.instructions} onChange={set('instructions')} />
          {id && (
            <Select id="status" label="Status" value={form.status} onChange={set('status')}>
              <option value="active">Active</option>
              <option value="discontinued">Discontinued (stops reminders)</option>
            </Select>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'Add medicine'}</Button>
            <Link to={id ? `/patient/medicines/${id}` : '/patient/medicines'} className="inline-flex h-12 items-center rounded-xl border-[1.5px] border-field px-6 text-[15px] font-semibold text-[#33433f]">Cancel</Link>
          </div>
        </form>
      </Card>
    </div>
  )
}
