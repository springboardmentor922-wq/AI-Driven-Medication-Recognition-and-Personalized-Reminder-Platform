import { useEffect, useState } from 'react'
import api, { errorMessage } from '../api'
import { Donut, HBars, StackedBars } from '../components/charts'
import { Alert, Card, Chip, PageHeader, Stat } from '../components/ui'

const PUSH = { sent: 'Push delivered', failed: 'Push failed', skipped: 'Push not configured', no_token: 'No device', 'n/a': 'In-app only' }

export default function AdminAnalytics() {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { api.get('/admin/analytics', { params: { days: 14 } }).then((r) => setD(r.data)).catch((e) => setError(errorMessage(e))) }, [])
  if (error) return <Alert>{error}</Alert>
  if (!d) return <p className="text-muted">Loading…</p>
  const maxC = Math.max(1, ...d.medicines_by_condition.map((c) => c.count))
  const r = d.refills
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Whole platform" title="Analytics" subtitle="Usage, adherence, notifications and refills across all patients (last 14 days)." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={d.users.total} note={`${d.users.active} active`} icon="users" tone="violet" />
        <Stat label="Platform adherence" value={d.doses.adherence === null ? '–' : `${d.doses.adherence}%`} note={`${d.doses.taken} of ${d.doses.total} doses`} icon="chart" tone="green" />
        <Stat label="Notifications" value={d.notifications.total} icon="bell" tone="sky" />
        <Stat label="Refills needed" value={r.low + r.critical + r.out} note={`${d.prescriptions} prescriptions stored`} icon="alert" tone="red" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Doses taken and missed" className="lg:col-span-2"><StackedBars data={d.doses.series} fmt={(x) => { const y = new Date(x + 'T00:00:00'); return `${y.getDate()}/${y.getMonth() + 1}` }} /></Card>
        <Card title="Adherence"><div className="flex justify-center"><Donut value={d.doses.adherence} label="Adherence" /></div>
          <div className="mt-3 flex flex-wrap justify-center gap-2">{Object.entries(d.users.by_role).map(([k, v]) => <Chip key={k}>{v} {k}</Chip>)}</div></Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Medicines by condition"><HBars plain color="#0d9488" rows={d.medicines_by_condition.map((c) => ({ label: c.condition, value: Math.round((c.count / maxC) * 100), note: String(c.count) }))} />{!d.medicines_by_condition.length && <p className="text-sm text-muted">No medicines yet.</p>}</Card>
        <Card title="Most missed medicines">{d.top_missed.map((m) => <div key={m.name} className="flex justify-between border-t border-line py-2 first:border-0"><b>{m.name}</b><Chip tone="bad">{m.missed} missed</Chip></div>)}{!d.top_missed.length && <p className="text-sm text-muted">Nothing missed.</p>}</Card>
        <Card title="Refill status">{[['out', 'Out of stock', 'bad'], ['critical', 'Almost out', 'bad'], ['low', 'Refill soon', 'warn'], ['ok', 'Enough stock', 'ok']].map(([k, l, t]) => <div key={k} className="flex justify-between border-t border-line py-2 first:border-0"><span>{l}</span><Chip tone={t}>{r[k] || 0}</Chip></div>)}</Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Notifications by type">{Object.entries(d.notifications.by_type).map(([k, v]) => <div key={k} className="flex justify-between border-t border-line py-2 first:border-0"><span className="capitalize">{k.replaceAll('_', ' ')}</span><b>{v}</b></div>)}
          <p className="mt-3 text-sm text-muted">{Object.entries(d.notifications.by_push_status).map(([k, v]) => `${PUSH[k] || k}: ${v}`).join(' · ')}</p></Card>
        <Card title="Recent activity">{d.recent_notifications.map((n) => <div key={n.id} className="border-t border-line py-2 first:border-0"><b className="text-sm">{n.title}</b><p className="text-xs text-muted">{new Date(n.created_at).toLocaleString()}</p></div>)}</Card>
      </div>
    </div>
  )
}
