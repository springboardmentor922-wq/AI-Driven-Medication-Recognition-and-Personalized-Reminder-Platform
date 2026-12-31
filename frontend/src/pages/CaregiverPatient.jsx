import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api, { errorMessage } from '../api'
import Report from '../components/Report'
import { Alert, Card, Chip, Initials, PageHeader } from '../components/ui'

const TONE = { ok: 'ok', low: 'warn', critical: 'bad', out: 'bad', no_schedule: 'neutral' }

export default function CaregiverPatient() {
  const { id } = useParams()
  const [d, setD] = useState(null)
  const [days, setDays] = useState(30)
  const [error, setError] = useState('')
  useEffect(() => { api.get(`/caregivers/patients/${id}/overview`, { params: { days } }).then((r) => setD(r.data)).catch((e) => setError(errorMessage(e))) }, [id, days])

  if (error) return <Alert>{error}</Alert>
  if (!d) return <p className="text-muted">Loading…</p>
  const p = d.patient
  const urgent = d.refills.filter((i) => ['low', 'critical', 'out'].includes(i.status))
  return (
    <div className="flex flex-col gap-6">
      <Link to="/caregiver" className="text-sm font-bold text-[#7c3aed]">← All patients</Link>
      <PageHeader eyebrow="Monitoring" title={p.full_name} subtitle={[p.contact_number, p.conditions.join(', ')].filter(Boolean).join(' · ')}>
        <div className="flex rounded-full bg-white p-1 shadow">{[7, 30, 90].map((x) => <button key={x} onClick={() => setDays(x)} className={`rounded-full px-4 py-2 text-sm font-bold ${days === x ? 'bg-gradient-to-r from-[#7c3aed] to-[#0d9488] text-white' : 'text-muted'}`}>{x} days</button>)}</div>
      </PageHeader>
      <div className="flex items-center gap-3"><Initials name={p.full_name} /><span className="text-sm text-muted">{p.email}</span></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recent missed doses">
          {!d.recent_missed.length && <p className="text-sm text-muted">No missed doses. Great!</p>}
          {d.recent_missed.map((m) => <div key={m.id} className="flex items-center justify-between gap-2 border-t border-line py-2.5 first:border-0"><div><b>{m.medicine_name}</b> <span className="text-muted">{m.dose_amount}</span><p className="text-xs text-muted">{new Date(m.scheduled_at).toLocaleString()}</p></div><Chip tone="bad">{m.auto_missed ? 'No response' : 'Marked missed'}</Chip></div>)}
        </Card>
        <Card title="Refills">
          {!urgent.length && <p className="text-sm text-muted">All medicines have enough stock.</p>}
          {urgent.map((i) => <div key={i.medicine_id} className="border-t border-line py-2.5 first:border-0"><div className="flex justify-between gap-2"><b>{i.medicine_name}</b><Chip tone={TONE[i.status]}>{i.days_left} days left</Chip></div><p className="text-sm text-muted">{i.message}</p></div>)}
        </Card>
      </div>
      <Card title="Medicines">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.medicines.map((m) => <div key={m.id} className="rounded-2xl bg-[#f6f4ff] p-3"><b>{m.name}</b> <span className="text-sm text-muted">{m.dosage}</span><p className="text-xs text-muted">{m.health_condition || 'No condition'} · {m.status}</p><p className="text-xs text-muted">{m.remaining ?? '–'} left{m.days_left != null ? ` · ${m.days_left} days` : ''}</p></div>)}
          {!d.medicines.length && <p className="text-sm text-muted">No medicines added yet.</p>}
        </div>
      </Card>
      <Report r={d.report} />
    </div>
  )
}
