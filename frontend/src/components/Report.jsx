import { Donut, HBars, Heat, StackedBars, TrendChart } from './charts'
import Icon from './icons'
import { Card, Stat } from './ui'

/** The adherence charts shared by the patient Insights page and the caregiver patient view. */
export default function Report({ r }) {
  const s = r.summary
  const t = r.trend
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Adherence" value={s.adherence === null ? '–' : `${s.adherence}%`} note={`${s.taken} of ${s.total} doses`} icon="chart" tone="violet" />
        <Stat label="Current streak" value={`${s.current_streak} days`} note={`Best: ${s.longest_streak} days`} icon="flame" tone="amber" />
        <Stat label="Missed doses" value={s.missed} note={`${r.missed_analysis.auto_missed} never answered`} icon="alert" tone="red" />
        <Stat label="On-time rate" value={r.timing.on_time_rate === null ? '–' : `${r.timing.on_time_rate}%`} note={r.timing.avg_delay_minutes === null ? '' : `Avg ${r.timing.avg_delay_minutes} min late`} icon="clock" tone="teal" />
      </div>

      <Card title="Smart insights">
        <ul className="flex flex-col gap-2">{r.insights.map((i) => <li key={i} className="flex gap-2 text-[15px]"><Icon name="check" className="mt-0.5 size-5 shrink-0 text-[#7c3aed]" />{i}</li>)}</ul>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Adherence trend" className="lg:col-span-2">
          <TrendChart data={r.daily} />
          {t.last_7 !== null && <p className="mt-2 text-sm text-muted">Last 7 days: <b>{t.last_7}%</b>{t.previous_7 !== null && <> · week before: <b>{t.previous_7}%</b> ({t.change > 0 ? '+' : ''}{t.change} points)</>}</p>}
        </Card>
        <Card title="Overall"><div className="flex justify-center"><Donut value={s.adherence} label="Adherence" /></div><p className="mt-2 text-center text-sm text-muted">{s.perfect_days} perfect days out of {s.active_days}</p></Card>
      </div>

      <Card title="Taken and missed per day">
        <StackedBars data={r.daily} fmt={(d) => { const x = new Date(d + 'T00:00:00'); return `${x.getDate()}/${x.getMonth() + 1}` }} />
        <p className="mt-2 flex gap-4 text-xs text-muted"><span><i className="mr-1 inline-block size-3 rounded bg-[#0d9488]" />Taken</span><span><i className="mr-1 inline-block size-3 rounded bg-[#fb7185]" />Missed</span></p>
      </Card>

      <Card title="Calendar"><Heat data={r.daily} /></Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="By medicine"><HBars rows={r.by_medicine.map((m) => ({ label: m.name, value: m.adherence, note: `${m.taken}/${m.total}` }))} />{!r.by_medicine.length && <p className="text-sm text-muted">No data yet.</p>}</Card>
        <Card title="By time of day"><HBars color="#0d9488" rows={r.by_period.map((m) => ({ label: m.period[0].toUpperCase() + m.period.slice(1), value: m.adherence, note: `${m.taken}/${m.total}` }))} /></Card>
        <Card title="By weekday"><HBars color="#0ea5e9" rows={r.by_weekday.map((m) => ({ label: m.weekday, value: m.adherence, note: `${m.taken}/${m.total}` }))} /></Card>
      </div>
    </div>
  )
}
