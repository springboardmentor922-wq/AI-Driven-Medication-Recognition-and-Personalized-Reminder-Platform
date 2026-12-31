import { useEffect, useState } from 'react'
import api, { errorMessage } from '../api'
import { Alert, Card, Chip, PageHeader, STATUS_LABEL, STATUS_TONE, Stat, fmtTime, todayStr } from '../components/ui'

const RANGES = [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']]
const fmtDate = (s) => new Date(s + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

function List({ title, items, empty }) {
  return (
    <Card title={`${title} (${items.length})`}>
      {!items.length && <p className="text-sm text-muted">{empty}</p>}
      {items.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3 first:border-0">
          <div>
            <b className="block text-[15px]">{d.medicine_name} <span className="font-medium text-muted">&middot; {d.dose_amount}</span></b>
            <span className="text-[13px] text-muted">
              {fmtDate(d.date)}, scheduled {fmtTime(d.time)}
              {d.reminder_sent_at && ` · reminder ${new Date(d.reminder_sent_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
              {d.action_at && !d.auto_missed && ` · recorded ${new Date(d.action_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
              {d.auto_missed && ' · no response'}
              {d.snooze_count > 0 && ` · snoozed ${d.snooze_count}x`}
            </span>
          </div>
          <Chip tone={STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Chip>
        </div>
      ))}
    </Card>
  )
}

export default function History() {
  const [range, setRange] = useState('day')
  const [on, setOn] = useState(todayStr())
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/doses/history', { params: { range, on } }).then((r) => { setData(r.data); setError('') }).catch((e) => setError(errorMessage(e)))
  }, [range, on])

  const max = data ? Math.max(1, ...data.days.map((d) => d.taken + d.missed + d.pending)) : 1
  const items = data?.items || []

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Your records" title="Medication history" subtitle="Every dose you took, missed or postponed." />
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-2" role="group" aria-label="Report period">
          {RANGES.map(([v, l]) => (
            <button key={v} aria-pressed={range === v} onClick={() => setRange(v)}
              className={`h-11 rounded-full border-2 px-5 text-sm font-bold ${range === v ? 'border-[#7c3aed] bg-[#efeafd] text-[#5b3fd0]' : 'border-field bg-white'}`}>{l}</button>
          ))}
        </div>
        <input type="date" aria-label="Pick a date" value={on} max={todayStr()} onChange={(e) => e.target.value && setOn(e.target.value)}
          className="h-11 rounded-xl border-[1.5px] border-field bg-white px-3 text-[15px] outline-none focus:border-brand" />
        {data && <span className="text-sm font-semibold text-muted">{data.start === data.end ? fmtDate(data.start) : `${fmtDate(data.start)} to ${fmtDate(data.end)}`}</span>}
      </div>
      <Alert>{error}</Alert>
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <Stat label="Taken" value={data.summary.taken} icon="check" tone="green" />
            <Stat label="Missed" value={data.summary.missed} icon="x" tone="red" />
            <Stat label="Waiting" value={data.summary.pending} icon="clock" tone="amber" />
            <Stat label="Adherence" icon="chart" tone="teal" value={data.summary.adherence == null ? 'No data' : `${data.summary.adherence}%`} note="Taken out of taken + missed" />
          </div>
          {range !== 'day' && (
            <Card title="Day by day">
              <div className="flex h-40 items-end gap-1.5 overflow-x-auto" role="img" aria-label="Doses taken and missed per day">
                {data.days.map((d) => (
                  <div key={d.date} className="flex h-full min-w-5 flex-1 flex-col justify-end gap-0.5" title={`${fmtDate(d.date)}: ${d.taken} taken, ${d.missed} missed`}>
                    <div className="rounded-t bg-[#d92d20]" style={{ height: `${(d.missed / max) * 100}%` }} />
                    <div className="rounded-t bg-[#10b981]" style={{ height: `${(d.taken / max) * 100}%` }} />
                    <span className="text-center text-[10px] text-muted">{Number(d.date.slice(8))}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 flex gap-4 text-xs font-semibold text-muted"><span><span className="mr-1 inline-block size-2.5 rounded-sm bg-[#10b981]" />Taken</span><span><span className="mr-1 inline-block size-2.5 rounded-sm bg-[#d92d20]" />Missed</span></p>
            </Card>
          )}
          <div className="grid items-start gap-5 md:grid-cols-2">
            <List title="Taken doses" items={items.filter((d) => d.status === 'taken')} empty="No taken doses in this period." />
            <List title="Missed doses" items={items.filter((d) => d.status === 'missed')} empty="No missed doses. Well done." />
          </div>
          {items.some((d) => d.status === 'pending' || d.status === 'snoozed') && (
            <List title="Waiting for your answer" items={items.filter((d) => d.status === 'pending' || d.status === 'snoozed')} empty="" />
          )}
        </>
      )}
    </div>
  )
}
