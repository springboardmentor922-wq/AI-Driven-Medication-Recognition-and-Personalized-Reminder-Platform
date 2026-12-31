import { useCallback, useEffect, useRef, useState } from 'react'
import { beep, browserEnabled, showAlert } from '../browserAlerts'
import api, { errorMessage } from '../api'
import { Capsule } from './decor'
import Icon from './icons'
import { fmtTime } from './ui'

/** The reminder pop-up (Milestone 2, step 3.3): shows doses that are due and lets the patient answer. */
export default function DueReminders() {
  const [due, setDue] = useState([])
  const [error, setError] = useState('')
  const seen = useRef(null)

  const load = useCallback(() => {
    api.get('/doses/due').then((r) => {
      setDue(r.data)
      const ids = new Set(r.data.map((d) => d.id))
      if (seen.current) {  // not on the first load: only doses that just became due
        const fresh = r.data.filter((d) => !seen.current.has(d.id))
        if (fresh.length) {
          beep()
          if (browserEnabled()) fresh.forEach((d) => showAlert('Time for ' + d.medicine_name, `${d.dose_amount} at ${d.time}. Open PillSync to mark it taken.`))
        }
      }
      seen.current = ids
    }).catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, 15000)
    window.addEventListener('pillsync:refresh', load)
    return () => { clearInterval(id); window.removeEventListener('pillsync:refresh', load) }
  }, [load])

  const act = async (dose, action) => {
    setError('')
    try {
      await api.post(`/doses/${dose.id}/action`, { action })
      setDue((d) => d.filter((x) => x.id !== dose.id))
      window.dispatchEvent(new Event('pillsync:changed'))
    } catch (e) { setError(errorMessage(e)); load() }
  }

  if (!due.length) return null
  return (
    <div className="fixed bottom-24 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3 md:bottom-4" role="region" aria-label="Medicine reminders">
      {error && <div role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-sm font-medium text-red-800 shadow">{error}</div>}
      {due.map((d) => (
        <div key={d.id} className="relative overflow-hidden rounded-3xl border border-white bg-white p-5 shadow-[0_24px_60px_-16px_rgba(76,47,184,0.55)]">
          <div className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-gradient-to-br from-[#ddd6fe] to-[#fbcfe8] opacity-70" />
          <Capsule className="floaty pointer-events-none absolute right-4 top-4 w-20 rotate-[24deg] drop-shadow-lg" a="#38bdf8" b="#f8fafc" />
          <span className="relative inline-flex items-center gap-1.5 rounded-full bg-[#efeafd] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#5b3fd0]"><Icon name="bell" className="size-3.5" />PillSync medicine reminder</span>
          <p className="relative mt-3 text-4xl font-extrabold tracking-tight">{fmtTime(d.time)}</p>
          <p className="relative mt-1 text-lg font-bold">{d.medicine_name} <span className="font-semibold text-muted">{d.dose_amount}</span></p>
          <p className="relative text-sm font-semibold text-[#7c3aed]">Scheduled medication</p>
          <p className="relative text-sm text-muted">Please follow your prescribed instructions.</p>
          <div className="relative mt-4 grid grid-cols-3 gap-2">
            <button onClick={() => act(d, 'taken')} className="flex h-11 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#059669] to-[#34d399] text-sm font-bold text-white shadow hover:brightness-110"><Icon name="check" className="size-4" strokeWidth={2.6} />Taken</button>
            <button onClick={() => act(d, 'missed')} className="flex h-11 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#f43f5e] to-[#fb923c] text-sm font-bold text-white shadow hover:brightness-110"><Icon name="x" className="size-4" strokeWidth={2.6} />Missed</button>
            <button onClick={() => act(d, 'snooze')} disabled={d.snooze_count >= 3} className="flex h-11 items-center justify-center gap-1 rounded-xl bg-[#fff1d6] text-sm font-bold text-[#b45309] hover:brightness-95 disabled:opacity-50"><Icon name="clock" className="size-4" />Snooze</button>
          </div>
        </div>
      ))}
    </div>
  )
}
