import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage } from '../api'
import { MiniBars } from '../components/charts'
import { EmptyState } from '../components/decor'
import { Alert, Button, Card, Chip, Field, PageHeader, Stat } from '../components/ui'

const TONE = { ok: 'ok', low: 'warn', critical: 'bad', out: 'bad', no_schedule: 'neutral', discontinued: 'neutral' }
const LABEL = { ok: 'Enough stock', low: 'Refill soon', critical: 'Almost out', out: 'Out of stock', no_schedule: 'No schedule' }
const BAR = { ok: '#0d9488', low: '#f59e0b', critical: '#fb7185', out: '#fb7185', no_schedule: '#cbd5e1' }
const fmt = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '–')

export default function Refills() {
  const [data, setData] = useState(null)
  const [open, setOpen] = useState(null)
  const [form, setForm] = useState({ kind: 'refill', quantity: '' })
  const [settings, setSettings] = useState({ units_per_dose: '', refill_lead_days: '' })
  const [msg, setMsg] = useState({ kind: 'ok', text: '' })

  const load = useCallback(() => api.get('/refills').then((r) => setData(r.data)).catch((e) => setMsg({ kind: 'error', text: errorMessage(e) })), [])
  useEffect(() => { load() }, [load])

  const act = async (id) => {
    try {
      await api.post(`/refills/${id}/stock`, { kind: form.kind, quantity: Number(form.quantity) })
      setMsg({ kind: 'ok', text: form.kind === 'refill' ? 'Refill saved.' : 'Stock count saved.' }); setForm({ ...form, quantity: '' }); load()
    } catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }) }
  }
  const saveSettings = async (id) => {
    try {
      await api.put(`/refills/${id}/settings`, { units_per_dose: settings.units_per_dose ? Number(settings.units_per_dose) : null, refill_lead_days: settings.refill_lead_days ? Number(settings.refill_lead_days) : null })
      setMsg({ kind: 'ok', text: 'Settings saved.' }); load()
    } catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }) }
  }

  if (!data) return <p className="text-muted">Loading…</p>
  const s = data.summary
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Never run out" title="Refill tracker" subtitle="PillSync counts your tablets as you take them and tells you when to refill." />
      <Alert kind={msg.kind}>{msg.text}</Alert>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Out or almost out" value={s.out + s.critical} icon="alert" tone="red" />
        <Stat label="Refill soon" value={s.low} icon="clock" tone="amber" />
        <Stat label="Enough stock" value={s.ok} icon="check" tone="green" />
        <Stat label="Medicines tracked" value={data.items.length} icon="pill" tone="violet" />
      </div>

      <Card title="Tablets taken per day (last 14 days)"><MiniBars data={data.consumption} /></Card>

      {!data.items.length ? <EmptyState title="No active medicines" text="Add a medicine and a schedule to see refill predictions."><Link to="/patient/medicines/new" className="font-bold text-[#7c3aed]">Add medicine</Link></EmptyState> : (
        <div className="grid gap-5 lg:grid-cols-2">
          {data.items.map((i) => {
            const pct = i.days_left === null ? 0 : Math.min(100, (i.days_left / Math.max(i.lead_days * 3, 14)) * 100)
            return (
              <article key={i.medicine_id} className="rounded-3xl border border-line bg-white p-5 shadow-[0_14px_34px_-14px_rgba(60,40,140,0.22)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><b className="block truncate text-lg">{i.medicine_name}</b><span className="text-sm text-muted">{i.dosage} · {i.health_condition || 'No condition'}</span></div>
                  <Chip tone={TONE[i.status]}>{LABEL[i.status]}</Chip>
                </div>
                <div className="mt-4 flex items-end justify-between"><div><span className="text-4xl font-extrabold">{i.days_left ?? '–'}</span> <span className="text-muted">days left</span></div><span className="text-sm text-muted">{i.remaining} left in stock</span></div>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#f1eefc]"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: BAR[i.status] }} /></div>
                <p className="mt-3 text-sm">{i.message}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-[#f6f4ff] p-3 text-center text-[13px]">
                  <div><dt className="text-muted">Uses / day</dt><dd className="font-bold">{i.avg_daily || '–'}</dd></div>
                  <div><dt className="text-muted">Runs out</dt><dd className="font-bold">{fmt(i.depletion_date)}</dd></div>
                  <div><dt className="text-muted">Refill by</dt><dd className="font-bold">{fmt(i.refill_date)}</dd></div>
                </dl>
                <button className="mt-3 text-sm font-bold text-[#7c3aed]" onClick={() => { setOpen(open === i.medicine_id ? null : i.medicine_id); setSettings({ units_per_dose: i.units_per_dose || '', refill_lead_days: '' }) }}>{open === i.medicine_id ? 'Close' : 'Update stock'}</button>
                {open === i.medicine_id && (
                  <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-line p-4">
                    <div className="flex flex-wrap gap-2">{[['refill', 'I bought more'], ['count', 'I counted what is left']].map(([k, l]) => <button key={k} onClick={() => setForm({ ...form, kind: k })} className={`rounded-full px-3 py-1.5 text-sm font-bold ${form.kind === k ? 'bg-[#7c3aed] text-white' : 'bg-[#f1eefc] text-muted'}`}>{l}</button>)}</div>
                    <div className="flex items-end gap-3"><div className="flex-1"><Field id={`q${i.medicine_id}`} type="number" min="0" label={form.kind === 'refill' ? 'Tablets bought' : 'Tablets left now'} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div><Button onClick={() => act(i.medicine_id)} disabled={form.quantity === ''}>Save</Button></div>
                    <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                      <Field id={`u${i.medicine_id}`} type="number" step="0.5" min="0" label="Tablets per dose (override)" value={settings.units_per_dose} onChange={(e) => setSettings({ ...settings, units_per_dose: e.target.value })} />
                      <Field id={`l${i.medicine_id}`} type="number" min="1" label="Warn me this many days early" placeholder={String(i.lead_days)} value={settings.refill_lead_days} onChange={(e) => setSettings({ ...settings, refill_lead_days: e.target.value })} />
                      <Button variant="secondary" onClick={() => saveSettings(i.medicine_id)}>Save</Button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
