import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage } from '../api'
import { useAuth } from '../auth/AuthContext'
import { Capsule, RoundPill } from '../components/decor'
import Icon from '../components/icons'
import { Alert, Card, Chip, PageHeader, STATUS_LABEL, STATUS_TONE, Stat, fmtTime } from '../components/ui'

const PERIODS = [
  ['morning', 'Morning', 'sun', 'bg-gradient-to-br from-[#fff3c4] to-[#ffd9a8]', 'bg-gradient-to-br from-[#fbbf24] to-[#f97316] text-white'],
  ['afternoon', 'Afternoon', 'sunset', 'bg-gradient-to-br from-[#ffe0e6] to-[#ffc9d6]', 'bg-gradient-to-br from-[#fb7185] to-[#e11d48] text-white'],
  ['night', 'Night', 'moon', 'bg-gradient-to-br from-[#e0dcff] to-[#c7d2fe]', 'bg-gradient-to-br from-[#6366f1] to-[#7c3aed] text-white'],
]
const STATUS_ICON = { taken: ['check', 'bg-[#10b981] text-white'], missed: ['x', 'bg-[#f43f5e] text-white'], snoozed: ['clock', 'bg-[#f59e0b] text-white'], pending: ['pill', 'bg-[#7c3aed] text-white'] }

function Ring({ value }) {
  const r = 52, c = 2 * Math.PI * r, v = value == null ? 0 : value
  return (
    <div className="relative size-36">
      <svg viewBox="0 0 128 128" className="size-full -rotate-90">
        <defs><linearGradient id="ringg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c3aed" /><stop offset="1" stopColor="#10b981" /></linearGradient></defs>
        <circle cx="64" cy="64" r={r} fill="none" stroke="#ece8ff" strokeWidth="12" />
        <circle cx="64" cy="64" r={r} fill="none" stroke="url(#ringg)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: 'stroke-dashoffset .8s ease' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-extrabold leading-none">{value == null ? '–' : `${value}%`}</span>
        <span className="mt-1 text-xs font-semibold text-muted">this week</span>
      </div>
    </div>
  )
}
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export default function PatientDashboard() {
  const { user } = useAuth()
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [refills, setRefills] = useState([])

  const load = useCallback(() => {
    api.get('/dashboard/patient').then((r) => setD(r.data)).catch((e) => setError(errorMessage(e)))
    api.get('/refills').then((r) => setRefills(r.data.items.filter((i) => ['low', 'critical', 'out'].includes(i.status)))).catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, 30000)
    window.addEventListener('pillsync:changed', load)
    return () => { clearInterval(id); window.removeEventListener('pillsync:changed', load) }
  }, [load])

  const act = async (dose, action) => {
    try { await api.post(`/doses/${dose.id}/action`, { action }); window.dispatchEvent(new Event('pillsync:changed')); window.dispatchEvent(new Event('pillsync:refresh')) }
    catch (e) { setError(errorMessage(e)) }
  }

  if (error && !d) return <Alert>{error}</Alert>
  if (!d) return <p className="text-muted">Loading…</p>

  const next = d.next_dose
  const nextIsDue = next && next.id && next.status !== 'snoozed'
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={today} title={`${greeting()}, ${user.full_name.split(' ')[0]}`} subtitle="Here is how your medicines are going today.">
        <Link to="/patient/scan" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 text-sm font-bold text-[#6d3fe0] shadow-lg ring-2 ring-[#c4b5fd] hover:bg-[#f6f4ff]"><Icon name="scan" className="size-4" />Scan prescription</Link>
        <Link to="/patient/medicines/new" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#fb7185] to-[#f97316] px-5 text-sm font-bold text-white shadow-lg hover:brightness-110"><Icon name="plus" className="size-4" strokeWidth={2.6} />Add medicine</Link>
      </PageHeader>
      <Alert>{error}</Alert>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
        <section className="flex min-h-60 flex-col justify-between gap-6 relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#4c2fb8] via-[#7c3aed] to-[#0f9488] p-7 text-white shadow-[0_24px_50px_-20px_rgba(76,47,184,0.7)]"><div className="pointer-events-none absolute -right-10 -top-12 size-52 rounded-full bg-[#fb7185]/35 blur-2xl" /><div className="pointer-events-none absolute -bottom-12 left-1/3 size-48 rounded-full bg-[#34d399]/30 blur-2xl" /><Capsule className="floaty pointer-events-none absolute right-6 top-5 w-28 rotate-[28deg] drop-shadow-xl" a="#fb7185" b="#fde68a" /><RoundPill className="floaty pointer-events-none absolute right-36 top-24 hidden w-10 drop-shadow-lg sm:block" color="#fbbf24" /><Capsule className="pointer-events-none absolute -bottom-3 right-16 w-24 rotate-[-18deg] opacity-90 drop-shadow-xl" a="#38bdf8" b="#e0f2fe" /><span className="relative text-[13px] font-bold uppercase tracking-widest text-[#fde68a]">{next ? (nextIsDue ? 'Due now' : 'Next dose') : 'Today'}</span>
          {next ? (
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div className="flex flex-col gap-1.5">
                <span className="text-5xl font-extrabold leading-none tracking-tight">{fmtTime(next.time)}</span>
                <span className="text-xl font-bold">{next.medicine_name}</span>
                <span className="text-sm text-white/85">{next.dose_amount}</span>
              </div>
              {nextIsDue && <button onClick={() => act(next, 'taken')} className="h-[52px] rounded-2xl bg-white px-7 text-base font-extrabold text-[#4c2fb8] shadow-xl hover:scale-[1.03] transition">Mark as taken</button>}
            </div>
          ) : (
            <div>
              <p className="text-2xl font-extrabold">{d.total_today ? 'All done for today' : 'Nothing scheduled today'}</p>
              <p className="text-sm text-white/85">{d.total_today ? 'Every dose is recorded.' : d.medicines_active ? 'Set up a schedule to get reminders.' : 'Add a medicine to get started.'}</p>
            </div>
          )}
        </section>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Active medicines" value={d.medicines_active} icon="pill" tone="violet" />
        <Stat label="Doses today" value={d.total_today} icon="calendar" tone="sky" />
        <Stat label="Taken" value={d.taken_today} icon="check" tone="green" />
        <Stat label="Missed" value={d.missed_today} icon="alert" tone={d.missed_today ? 'red' : 'amber'} />
      </div>
      {refills.length > 0 && (
        <Link to="/patient/refills" className="flex flex-col gap-1 rounded-3xl bg-gradient-to-r from-[#fff1d6] to-[#ffe4e8] p-5 shadow hover:brightness-95">
          <b className="flex items-center gap-2 text-[#9a3412]"><Icon name="refill" className="size-5" />Refill watch</b>
          {refills.slice(0, 3).map((i) => <span key={i.medicine_id} className="text-sm font-semibold text-[#7c2d12]">{i.message}</span>)}
        </Link>
      )}
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Today's doses</h2>
          <span className="text-sm text-muted">{d.taken_today} of {d.total_today} taken{d.missed_today ? `, ${d.missed_today} missed` : ''} &middot; {d.medicines_active} active medicine{d.medicines_active === 1 ? '' : 's'}</span>
        </div>
        {!d.total_today ? (
          <p className="text-[15px] text-muted">No doses today. <Link to="/patient/schedule" className="font-bold text-brand">Set up a schedule</Link> to get reminders.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {PERIODS.map(([key, label, icon, panel, badge]) => (
              <div key={key} className={`flex flex-col gap-2.5 rounded-3xl p-4 ${panel}`}>
                <span className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-[#3d4b48]"><span className={`flex size-8 items-center justify-center rounded-xl ${badge}`}><Icon name={icon} className="size-4" /></span>{label}</span>
                {d.today.filter((x) => x.period === key).map((x) => (
                  <div key={`${x.schedule_id}-${x.time}`} className="flex flex-col gap-2 rounded-2xl bg-white p-3 shadow-sm">
                    <div className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${(STATUS_ICON[x.status] || STATUS_ICON.pending)[1]}`}><Icon name={(STATUS_ICON[x.status] || STATUS_ICON.pending)[0]} className="size-4" strokeWidth={2.6} /></span><b className="truncate text-[15px]">{x.medicine_name}</b></span><span className="whitespace-nowrap text-[13px] font-bold text-muted">{fmtTime(x.time)}</span></div>
                    <div className="flex items-center justify-between gap-2">
                      <Chip tone={STATUS_TONE[x.status]}>{STATUS_LABEL[x.status]}</Chip>
                      {x.id && (x.status === 'pending' || x.status === 'snoozed') && <button onClick={() => act(x, 'taken')} className="h-9 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#0f9488] px-3.5 text-[13px] font-bold text-white shadow">Mark taken</button>}
                    </div>
                  </div>
                ))}
                {!d.today.some((x) => x.period === key) && <span className="text-sm text-muted">Nothing scheduled</span>}
              </div>
            ))}
          </div>
        )}
      </Card>
        </div>
        <aside className="flex flex-col gap-6 lg:sticky lg:top-24">
        <section className="flex flex-col gap-4 rounded-3xl border border-line bg-white p-6 shadow-[0_10px_30px_-12px_rgba(15,31,29,0.12)]">
          <div className="flex items-baseline justify-between"><h2 className="text-[17px] font-bold">This week</h2>{d.streak > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-[#fff1d6] px-3 py-1 text-[13px] font-bold text-[#c2410c]"><Icon name="flame" className="size-4" />{d.streak}-day streak</span>}</div>
          <div className="grid grid-cols-7 gap-1.5">
            {d.week.map((day) => {
              const total = day.taken + day.missed
              const tone = !total ? 'bg-[#f1eefc] text-muted border-[#f1eefc]' : day.missed ? 'bg-[#ffe4e8] text-[#be123c] border-[#fb7185]' : 'bg-gradient-to-br from-[#7c3aed] to-[#10b981] text-white border-transparent'
              return (
                <div key={day.date} className="flex flex-col items-center gap-1.5">
                  <div className={`flex aspect-square w-full max-w-10 items-center justify-center rounded-full border-2 text-xs font-extrabold ${tone}`}>{total ? `${day.taken}/${day.taken + day.missed + day.pending}` : ''}</div>
                  <span className="text-xs font-semibold text-muted">{DAY[new Date(day.date + 'T00:00:00').getDay()]}</span>
                </div>
              )
            })}
          </div>
          <div className="flex items-center gap-5">
            <Ring value={d.week_adherence} />
            <p className="text-sm text-muted">{d.week_adherence == null ? 'Adherence appears after your first recorded dose.' : 'Share of doses taken, out of taken plus missed, over the last 7 days.'}</p>
          </div>
        </section>
        <Card title="Quick actions" className="flex flex-col gap-2">
          {[['/patient/medicines/new', 'plus', 'Add a medicine', 'from-[#fb7185] to-[#f97316]'], ['/patient/schedule', 'calendar', 'Set a schedule', 'from-[#0284c7] to-[#38bdf8]'], ['/patient/history', 'history', 'View history', 'from-[#7c3aed] to-[#c084fc]']].map(([to, icon, label, g]) => (
            <Link key={to} to={to} className="flex items-center gap-3 rounded-2xl p-2 text-[15px] font-bold hover:bg-[#f6f4ff]">
              <span className={`flex size-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow ${g}`}><Icon name={icon} className="size-5" /></span>
              <span className="flex-1">{label}</span><Icon name="arrow" className="size-4 text-muted" />
            </Link>
          ))}
        </Card>
        </aside>
      </div>
    </div>
  )
}
