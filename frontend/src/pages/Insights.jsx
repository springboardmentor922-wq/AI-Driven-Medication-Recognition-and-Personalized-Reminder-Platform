import { useEffect, useState } from 'react'
import api, { errorMessage } from '../api'
import Report from '../components/Report'
import { Alert, Button, Card, PageHeader } from '../components/ui'

export default function Insights() {
  const [days, setDays] = useState(30)
  const [r, setR] = useState(null)
  const [refills, setRefills] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    setR(null)
    api.get('/analytics/adherence', { params: { days } }).then((x) => setR(x.data)).catch((e) => setError(errorMessage(e)))
  }, [days])
  useEffect(() => { api.get('/refills').then((x) => setRefills(x.data.items.filter((i) => ['low', 'critical', 'out'].includes(i.status)))).catch(() => {}) }, [])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Your progress" title="Insights" subtitle="How well you are following your plan, and what to improve.">
        <div className="flex rounded-full bg-white p-1 shadow print:hidden">
          {[7, 30, 90].map((d) => <button key={d} onClick={() => setDays(d)} className={`rounded-full px-4 py-2 text-sm font-bold ${days === d ? 'bg-gradient-to-r from-[#7c3aed] to-[#0d9488] text-white' : 'text-muted'}`}>{d} days</button>)}
        </div>
        <Button variant="secondary" className="print:hidden" onClick={() => window.print()}>Print report</Button>
      </PageHeader>
      <Alert>{error}</Alert>
      {!r && !error && <p className="text-muted">Loading…</p>}
      {r && <Report r={r} />}
      {refills.length > 0 && (
        <Card title="Needs a refill">{refills.map((i) => <p key={i.medicine_id} className="border-t border-line py-2 first:border-0">{i.message}</p>)}</Card>
      )}
    </div>
  )
}
