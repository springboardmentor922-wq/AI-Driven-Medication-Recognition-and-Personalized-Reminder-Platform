import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api, { errorMessage } from '../api'
import Icon from '../components/icons'
import { Alert, Button, Card, Chip, Field, PageHeader, STATUS_LABEL, STATUS_TONE, Select, fmtTime, todayStr } from '../components/ui'

const PERIODS = [
  ['morning', 'Morning', 'sun', 'from-[#fff3c4] to-[#ffd9a8]', 'from-[#fbbf24] to-[#f97316]'],
  ['afternoon', 'Afternoon', 'sunset', 'from-[#ffe0e6] to-[#ffc9d6]', 'from-[#fb7185] to-[#e11d48]'],
  ['night', 'Night', 'moon', 'from-[#e0dcff] to-[#c7d2fe]', 'from-[#6366f1] to-[#7c3aed]'],
]

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DEFAULT_TIMES = ['08:00', '14:00', '20:00', '22:00', '06:00', '12:00']

const blank = (medicineId = '', dose = '') => ({
  id: null, medicine_id: medicineId, dose_amount: dose, times: ['08:00'], start_date: todayStr(), end_date: '', repeat_type: 'daily', repeat_days: [],
})

export default function Schedule() {
  const [params] = useSearchParams()
  const [medicines, setMedicines] = useState([])
  const [schedules, setSchedules] = useState(null)
  const [today, setToday] = useState([])
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [m, s, t] = await Promise.all([api.get('/medicines', { params: { status: 'active' } }), api.get('/schedules'), api.get('/doses/today')])
      setMedicines(m.data)
      setSchedules(s.data)
      setToday(t.data)
      return m.data
    } catch (e) { setError(errorMessage(e)) }
  }, [])

  useEffect(() => {
    load().then((meds) => {
      const pre = params.get('medicine')
      const med = meds?.find((x) => String(x.id) === pre)
      if (med) setForm(blank(med.id, med.dosage))
    })
  }, [load, params])

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const pickMedicine = (e) => {
    const med = medicines.find((m) => String(m.id) === e.target.value)
    setForm({ ...form, medicine_id: e.target.value, dose_amount: form.dose_amount || med?.dosage || '' })
  }
  const setFrequency = (e) => {
    const n = Number(e.target.value)
    setForm({ ...form, times: Array.from({ length: n }, (_, i) => form.times[i] || DEFAULT_TIMES[i]) })
  }
  const setTime = (i) => (e) => setForm({ ...form, times: form.times.map((t, j) => (j === i ? e.target.value : t)) })
  const toggleDay = (d) => setForm({ ...form, repeat_days: form.repeat_days.includes(d) ? form.repeat_days.filter((x) => x !== d) : [...form.repeat_days, d] })

  const save = async (e) => {
    e.preventDefault()
    setError(''); setOk('')
    if (!form.medicine_id) return setError('Choose a medicine.')
    if (!form.dose_amount.trim()) return setError('Enter the dose, for example 1 tablet.')
    if (form.times.some((t) => !t)) return setError('Set a time for every dose.')
    if (new Set(form.times).size !== form.times.length) return setError('Each dose needs a different time.')
    if (form.repeat_type === 'weekly' && !form.repeat_days.length) return setError('Choose at least one day of the week.')
    setBusy(true)
    const body = {
      medicine_id: Number(form.medicine_id), dose_amount: form.dose_amount.trim(), times: form.times, start_date: form.start_date,
      end_date: form.end_date || null, repeat_type: form.repeat_type, repeat_days: form.repeat_type === 'weekly' ? form.repeat_days : null,
    }
    try {
      if (form.id) await api.put(`/schedules/${form.id}`, body)
      else await api.post('/schedules', body)
      setOk(form.id ? 'Schedule updated. Changes apply to future doses.' : 'Schedule saved. You will get reminders at these times.')
      setForm(null)
      load()
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  const edit = (s) => setForm({ ...s, end_date: s.end_date || '', repeat_days: s.repeat_days || [] })
  const toggle = async (s) => {
    try { await api.patch(`/schedules/${s.id}/active`, { is_active: !s.is_active }); load() } catch (e) { setError(errorMessage(e)) }
  }
  const remove = async (s) => {
    if (!window.confirm('Delete this schedule?')) return
    try { await api.delete(`/schedules/${s.id}`); load() } catch (e) { setError(errorMessage(e)) }
  }

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageHeader eyebrow="Plan your day" title="Medication schedule" subtitle="Choose when each medicine should be taken. Reminders follow these times.">
        {!form && <Button onClick={() => setForm(blank())} disabled={!medicines.length}>New schedule</Button>}
      </PageHeader>
      <Alert>{error}</Alert>
      {ok && <Alert kind="ok">{ok}</Alert>}

      <Card title="Today's medication schedule">
        {!today.length ? (
          <p className="text-[15px] text-muted">Nothing is scheduled for today. Create a schedule below to get reminders.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {PERIODS.map(([key, label, icon, panel, badge]) => (
              <div key={key} className={`flex flex-col gap-2.5 rounded-3xl bg-gradient-to-br p-4 ${panel}`}>
                <span className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-[#3d4b48]"><span className={`flex size-8 items-center justify-center rounded-xl bg-gradient-to-br text-white ${badge}`}><Icon name={icon} className="size-4" /></span>{label}</span>
                {today.filter((x) => x.period === key).map((x) => (
                  <div key={`${x.schedule_id}-${x.time}`} className="flex flex-col gap-1 rounded-2xl bg-white p-3 shadow-sm">
                    <span className="text-xl font-extrabold">{fmtTime(x.time)}</span>
                    <b className="text-[15px]">{x.medicine_name} <span className="font-medium text-muted">{x.dose_amount}</span></b>
                    <div><Chip tone={STATUS_TONE[x.status]}>{STATUS_LABEL[x.status]}</Chip></div>
                  </div>
                ))}
                {!today.some((x) => x.period === key) && <span className="text-sm text-muted">Nothing scheduled</span>}
              </div>
            ))}
          </div>
        )}
      </Card>
      {schedules && !medicines.length && <Card><p className="text-[15px] text-muted">Add a medicine first, then come back to schedule it.</p></Card>}

      {form && (
        <Card title={form.id ? 'Edit schedule' : 'New schedule'}>
          <form onSubmit={save} className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select id="med" label="Select medicine" value={form.medicine_id} onChange={pickMedicine} disabled={!!form.id}>
                <option value="">Choose a medicine</option>
                {medicines.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.dosage})</option>)}
              </Select>
              <Field id="dose" label="Dose per time" placeholder="e.g. 1 tablet" value={form.dose_amount} onChange={set('dose_amount')} />
              <Select id="freq" label="Frequency" value={form.times.length} onChange={setFrequency}>
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n === 1 ? 'Once a day' : `${n} times a day`}</option>)}
              </Select>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">Dose times</span>
                <div className="flex flex-wrap gap-2">
                  {form.times.map((t, i) => (
                    <input key={i} type="time" aria-label={`Dose ${i + 1} time`} value={t} onChange={setTime(i)}
                      className="h-12 rounded-xl border-[1.5px] border-field bg-white px-3 text-base outline-none focus:border-brand" />
                  ))}
                </div>
              </div>
              <Field id="start" type="date" label="Start date" value={form.start_date} onChange={set('start_date')} />
              <Field id="end" type="date" label="End date (optional)" value={form.end_date} onChange={set('end_date')} />
            </div>
            {(() => {
              const m = medicines.find((x) => String(x.id) === String(form.medicine_id))
              return m && (
                <div className="flex flex-wrap items-start gap-4 rounded-2xl bg-gradient-to-br from-[#f5f3ff] to-[#ecfdf5] p-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#c084fc] text-white"><Icon name="pill" className="size-6" /></span>
                  <dl className="grid flex-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                    <div><dt className="text-muted">Medicine</dt><dd className="font-bold">{m.name} &middot; {m.medicine_type}</dd></div>
                    <div><dt className="text-muted">Prescribed dosage</dt><dd className="font-bold">{m.dosage}</dd></div>
                    <div><dt className="text-muted">Prescribed frequency</dt><dd className="font-bold">{m.frequency === 1 ? 'Once' : `${m.frequency} times`} a day</dd></div>
                    <div><dt className="text-muted">Quantity left</dt><dd className="font-bold">{m.total_quantity}</dd></div>
                    {m.instructions && <div className="sm:col-span-2"><dt className="text-muted">Instructions</dt><dd className="font-semibold">{m.instructions}</dd></div>}
                  </dl>
                </div>
              )
            })()}
            <div className="flex flex-col gap-2.5">
              <Select id="repeat" label="Repeat" value={form.repeat_type} onChange={set('repeat_type')}>
                <option value="daily">Every day</option>
                <option value="weekly">Selected days of the week</option>
              </Select>
              {form.repeat_type === 'weekly' && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Days of the week">
                  {DAYS.map((d, i) => (
                    <button type="button" key={d} aria-pressed={form.repeat_days.includes(i)} onClick={() => toggleDay(i)}
                      className={`h-11 min-w-14 rounded-full border-2 px-4 text-sm font-bold ${form.repeat_days.includes(i) ? 'border-[#7c3aed] bg-[#efeafd] text-[#5b3fd0]' : 'border-field bg-white'}`}>{d}</button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save schedule'}</Button>
              <Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      {schedules && (
        <Card title="Your schedules">
          {!schedules.length && <p className="text-sm text-muted">No schedules yet.</p>}
          {schedules.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line py-4 first:border-0">
              <div className="min-w-48 flex-1">
                <b className="block text-[16px]">{s.medicine_name} <span className="font-medium text-muted">&middot; {s.dose_amount}</span></b>
                <span className="text-sm text-muted">
                  {s.times.map(fmtTime).join(', ')} &middot; {s.repeat_type === 'daily' ? 'Every day' : s.repeat_days.map((d) => DAYS[d]).join(', ')}
                </span>
              </div>
              <Chip tone={s.is_active ? 'ok' : 'neutral'}>{s.is_active ? 'Active' : 'Paused'}</Chip>
              <div className="flex gap-2">
                <button onClick={() => edit(s)} className="h-10 rounded-[10px] border-[1.5px] border-brand px-4 text-sm font-bold text-brand">Edit</button>
                <button onClick={() => toggle(s)} className="h-10 rounded-[10px] border-[1.5px] border-field px-4 text-sm font-bold">{s.is_active ? 'Pause' : 'Resume'}</button>
                <button onClick={() => remove(s)} className="h-10 rounded-[10px] px-3 text-sm font-bold text-[#b42318] hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
