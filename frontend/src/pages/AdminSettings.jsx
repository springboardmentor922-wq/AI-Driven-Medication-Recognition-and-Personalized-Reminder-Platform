import { useEffect, useState } from 'react'
import api, { errorMessage } from '../api'
import { Alert, Button, Card, Chip, Field, PageHeader } from '../components/ui'

const SWITCHES = [['channel_push', 'Phone and browser push', 'push'], ['channel_email', 'Email', 'email'], ['channel_sms', 'SMS', 'sms']]

export default function AdminSettings() {
  const [d, setD] = useState(null)
  const [v, setV] = useState({})
  const [msg, setMsg] = useState({ kind: 'ok', text: '' })
  useEffect(() => { api.get('/admin/settings').then((r) => { setD(r.data); setV(r.data.values) }).catch((e) => setMsg({ kind: 'error', text: errorMessage(e) })) }, [])
  const save = async () => {
    try { const r = await api.put('/admin/settings', { values: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)])) }); setD(r.data); setV(r.data.values); setMsg({ kind: 'ok', text: 'Settings saved. They apply within a few seconds.' }) }
    catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }) }
  }
  if (!d) return <Alert kind={msg.kind}>{msg.text || 'Loading…'}</Alert>
  const nums = Object.entries(d.spec).filter(([k]) => !k.startsWith('channel_'))
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader eyebrow="Administration" title="Notification settings" subtitle={`Rules for reminders, refills and alerts. Times use ${d.timezone}.`} />
      <Alert kind={msg.kind}>{msg.text}</Alert>
      <Card title="Reminder and alert rules">
        <div className="grid gap-4 sm:grid-cols-2">{nums.map(([k, s]) => <Field key={k} id={k} type="number" min={s.min} max={s.max} label={s.label} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} hint={`${s.min} to ${s.max}. Default ${s.default}.`} />)}</div>
      </Card>
      <Card title="Delivery channels">
        {SWITCHES.map(([k, label, ch]) => (
          <div key={k} className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-0">
            <div><b>{label}</b><p className="text-sm text-muted">{d.channels[ch].ready ? 'Configured on the server.' : d.channels[ch].detail || 'Not configured in backend/.env yet.'}</p></div>
            <div className="flex items-center gap-3"><Chip tone={d.channels[ch].ready ? 'ok' : 'warn'}>{d.channels[ch].ready ? 'Ready' : 'Not set up'}</Chip>
              <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" className="size-5 accent-[#7c3aed]" checked={!!Number(v[k])} onChange={(e) => setV({ ...v, [k]: e.target.checked ? 1 : 0 })} />On</label></div>
          </div>
        ))}
      </Card>
      <div><Button onClick={save}>Save settings</Button></div>
    </div>
  )
}
