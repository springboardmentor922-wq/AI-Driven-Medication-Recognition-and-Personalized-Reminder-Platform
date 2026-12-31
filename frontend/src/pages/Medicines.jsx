import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage } from '../api'
import { EmptyState } from '../components/decor'
import Icon from '../components/icons'
import { Alert, Chip, PageHeader, STATUS_LABEL, STATUS_TONE } from '../components/ui'

const TILES = ['from-[#7c3aed] to-[#c084fc]', 'from-[#f43f5e] to-[#fb923c]', 'from-[#0284c7] to-[#38bdf8]', 'from-[#059669] to-[#6ee7b7]', 'from-[#f59e0b] to-[#fb7185]']

const tabs = [['', 'All'], ['active', 'Active'], ['discontinued', 'Discontinued']]

export default function Medicines() {
  const [items, setItems] = useState(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      api.get('/medicines', { params: { q: q || undefined, status: status || undefined } })
        .then((r) => setItems(r.data))
        .catch((e) => setError(errorMessage(e)))
    }, 250) // wait for the user to stop typing
    return () => clearTimeout(t)
  }, [q, status])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Your cabinet" title="My medicines" subtitle="Everything you take, in one place.">
        <Link to="/patient/scan" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 text-sm font-bold text-[#6d3fe0] shadow-lg ring-2 ring-[#c4b5fd] hover:bg-[#f6f4ff]"><Icon name="scan" className="size-4" />Scan prescription</Link>
        <Link to="/patient/medicines/new" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#fb7185] to-[#f97316] px-5 text-sm font-bold text-white shadow-lg hover:brightness-110"><Icon name="plus" className="size-4" strokeWidth={2.6} />Add medicine</Link>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-3">
        <input aria-label="Search medicines" type="search" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)}
          className="h-11 w-full max-w-xs rounded-xl border-[1.5px] border-field bg-white px-3.5 text-[15px] outline-none focus:border-brand" />
        <div className="flex gap-2" role="group" aria-label="Filter by status">
          {tabs.map(([v, label]) => (
            <button key={v} onClick={() => setStatus(v)} aria-pressed={status === v}
              className={`h-11 rounded-full border-2 px-4 text-sm font-bold ${status === v ? 'border-[#7c3aed] bg-[#efeafd] text-[#5b3fd0]' : 'border-field bg-white'}`}>{label}</button>
          ))}
        </div>
      </div>
      <Alert>{error}</Alert>
      {items === null ? <p className="text-muted">Loading…</p> : !items.length ? (
        <EmptyState title={q || status ? 'No matches' : 'No medicines yet'} text={q || status ? 'No medicines match your search.' : 'Tap "Add medicine" to add your first one.'} />
      ) : (
        <div className="flex flex-col gap-8">
          {Object.entries(items.reduce((g, m) => { const k = m.health_condition || 'Other'; (g[k] = g[k] || []).push(m); return g }, {})).sort(([a], [b]) => (a === 'Other') - (b === 'Other') || a.localeCompare(b)).map(([cond, list]) => (
          <section key={cond} className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><span className="rounded-full bg-[#efeafd] px-3 py-1 text-sm text-[#5b3fd0]">{cond}</span><span className="text-sm font-semibold text-muted">{list.length}</span></h2>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((m, i) => (
            <Link key={m.id} to={`/patient/medicines/${m.id}`} className="flex flex-col gap-3 rounded-3xl border border-line bg-white p-5 shadow-[0_14px_34px_-14px_rgba(60,40,140,0.22)] transition hover:-translate-y-1">
              <div className="flex items-start gap-3">
                <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow ${TILES[i % TILES.length]}`}><Icon name="pill" className="size-6" /></span>
                <div className="min-w-0 flex-1"><b className="block text-lg">{m.name}</b><span className="text-sm text-muted capitalize">{m.medicine_type} &middot; {m.dosage}</span></div>
                <Chip tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Chip>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                <span>{m.frequency}x a day</span>
                <span>{m.remaining ?? m.total_quantity} left{m.days_left != null ? ` (${m.days_left} days)` : ''}</span>
                {m.health_condition && <span>{m.health_condition}</span>}
              </div>
              {['low', 'critical', 'out'].includes(m.refill_status) && <span className="w-fit rounded-full bg-[#ffe4e8] px-3 py-1 text-xs font-bold text-[#be123c]">{m.refill_status === 'out' ? 'Out of stock' : 'Refill soon'}</span>}
              <span className="text-[13px] font-bold text-[#7c3aed]">{m.schedule_count ? `${m.schedule_count} schedule${m.schedule_count > 1 ? 's' : ''}` : 'No schedule yet'}</span>
            </Link>
          ))}
          </div>
          </section>
          ))}
        </div>
      )}
    </div>
  )
}
