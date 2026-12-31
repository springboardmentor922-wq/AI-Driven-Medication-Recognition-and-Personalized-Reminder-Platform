import { useCallback, useEffect, useState } from 'react'
import api, { errorMessage } from '../api'
import { beep, browserEnabled, browserSupported, disableBrowserAlerts, enableBrowserAlerts, showAlert } from '../browserAlerts'
import Icon from '../components/icons'
import { Alert, Button, Card, Chip, PageHeader } from '../components/ui'
import { enablePush, pushConfigured, pushSupported } from '../firebase'

const LABEL = {
  medicine_reminder: 'Reminder', missed_dose: 'Missed dose', snoozed_reminder: 'Snoozed reminder', schedule_update: 'Schedule update',
  refill_alert: 'Refill', prescription_expiry: 'Prescription', emergency_alert: 'Urgent', test: 'Test',
}
const TONE = { medicine_reminder: 'ok', missed_dose: 'bad', snoozed_reminder: 'warn', schedule_update: 'neutral', refill_alert: 'warn', prescription_expiry: 'warn', emergency_alert: 'bad', test: 'neutral' }
const ST = { sent: ['ok', 'Delivered'], failed: ['bad', 'Failed'], skipped: ['warn', 'Not sent'], no_token: ['warn', 'No device'] }

const CHANNELS = [
  ['in_app', 'In-app', 'bell'],
  ['browser', 'Browser pop-up', 'sun'],
  ['push', 'Phone push', 'send'],
  ['email', 'Email', 'user'],
  ['sms', 'SMS', 'calendar'],
]

export default function Notifications() {
  const [items, setItems] = useState(null)
  const [ch, setCh] = useState(null)
  const [results, setResults] = useState({})
  const [busy, setBusy] = useState('')
  const [browserOn, setBrowserOn] = useState(browserEnabled())
  const [msg, setMsg] = useState({ kind: 'ok', text: '' })

  const load = useCallback(() => api.get('/notifications').then((r) => setItems(r.data)).catch((e) => setMsg({ kind: 'error', text: errorMessage(e) })), [])
  const loadCh = useCallback(() => api.get('/notifications/channels').then((r) => setCh(r.data)).catch(() => {}), [])
  useEffect(() => { load(); loadCh() }, [load, loadCh])

  const readAll = async () => { await api.post('/notifications/read-all'); load(); window.dispatchEvent(new Event('pillsync:changed')) }

  const turnOnPush = async () => {
    try { await enablePush(); setMsg({ kind: 'ok', text: 'Phone/browser push is on for this device.' }); loadCh() }
    catch (e) { setMsg({ kind: 'error', text: e.message }) }
  }
  const toggleBrowser = async () => {
    try {
      if (browserOn) { disableBrowserAlerts(); setBrowserOn(false) } else { await enableBrowserAlerts(); setBrowserOn(true) }
      setMsg({ kind: 'ok', text: '' })
    } catch (e) { setMsg({ kind: 'error', text: e.message }) }
  }
  const test = async (channel) => {
    setBusy(channel); setMsg({ kind: 'ok', text: '' })
    try {
      const r = await api.post('/notifications/test', { channel })
      setResults((o) => ({ ...o, ...r.data.results }))
      if (channel === 'browser') return
      load(); loadCh(); window.dispatchEvent(new Event('pillsync:changed'))
    } catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }) } finally { setBusy('') }
  }
  const testBrowser = async () => {
    if (!browserEnabled()) return setMsg({ kind: 'error', text: 'Turn on browser pop-ups first.' })
    showAlert('PillSync test alert', 'If you can see this, browser pop-ups work.'); beep()
    setResults((o) => ({ ...o, browser: { status: 'sent', detail: 'Pop-up shown on this device.' } }))
  }

  const state = (key) => {
    if (!ch) return null
    if (key === 'browser') return browserOn ? ['ok', 'On'] : ['warn', 'Off']
    if (key === 'in_app') return ['ok', 'Always on']
    const c = ch[key]
    if (c.ready) return ['ok', 'Ready']
    return c.configured ? ['warn', 'Needs attention'] : ['bad', 'Not set up']
  }

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader eyebrow="Stay informed" title="Alerts" subtitle="Reminders, missed doses, refills and expiring prescriptions. Choose where you want to receive them.">
        {items?.some((n) => !n.is_read) && <Button variant="secondary" onClick={readAll}>Mark all as read</Button>}
      </PageHeader>
      <Alert kind={msg.kind}>{msg.text}</Alert>

      <Card title="Where your alerts are sent">
        <div className="grid gap-3 sm:grid-cols-2">
          {CHANNELS.map(([key, name, icon]) => {
            const s = state(key); const res = results[key]
            const c = ch?.[key]
            return (
              <div key={key} className="flex flex-col gap-2 rounded-2xl border border-line bg-[#faf9ff] p-4">
                <div className="flex items-center justify-between gap-2">
                  <b className="flex items-center gap-2"><Icon name={icon} className="size-5 text-[#7c3aed]" />{name}</b>
                  {s && <Chip tone={s[0]}>{s[1]}</Chip>}
                </div>
                <p className="text-[13px] text-muted">
                  {key === 'browser' ? (browserSupported() ? 'Shows a pop-up and a beep on this device while PillSync is open in a tab. No set-up needed.' : 'This browser does not support notifications.') : c?.detail}
                  {c?.target && <> Sent to <b>{c.target}</b>.</>}
                  {key === 'push' && c?.last_error && <span className="mt-1 block font-semibold text-[#be123c]">Last error: {c.last_error}</span>}
                </p>
                {res && <p className={`text-[13px] font-semibold ${res.status === 'sent' ? 'text-[#15803d]' : 'text-[#b45309]'}`}>Test: {(ST[res.status] || ['', res.status])[1]}. {res.detail}</p>}
                <div className="mt-auto flex flex-wrap gap-2">
                  {key === 'browser' && <Button variant="secondary" className="!h-9 !px-4 !text-sm" onClick={toggleBrowser} disabled={!browserSupported()}>{browserOn ? 'Turn off' : 'Turn on'}</Button>}
                  {key === 'push' && <Button variant="secondary" className="!h-9 !px-4 !text-sm" onClick={turnOnPush} disabled={!pushSupported() || !pushConfigured()}>{pushConfigured() ? 'Turn on for this device' : 'Firebase not set up'}</Button>}
                  <Button className="!h-9 !px-4 !text-sm" disabled={busy === key} onClick={() => (key === 'browser' ? testBrowser() : test(key))}>{busy === key ? 'Sending…' : 'Send test'}</Button>
                </div>
              </div>
            )
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => test('all')} disabled={busy === 'all'}>{busy === 'all' ? 'Sending…' : 'Test everything'}</Button>
          <span className="text-[13px] text-muted">Email needs <code>SMTP_*</code> in backend/.env. Phone push needs Firebase. Browser pop-ups and in-app alerts always work.</span>
        </div>
      </Card>

      <Card title="Recent alerts">
        {items === null && <p className="text-muted">Loading…</p>}
        {items?.length === 0 && <p className="text-sm text-muted">Nothing yet. Reminders appear here when a dose is due.</p>}
        {items?.map((n) => (
          <div key={n.id} className={`flex flex-col gap-1 border-t border-line py-3.5 first:border-0 ${n.is_read ? 'opacity-70' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="text-[15px]">{n.title}</b>
              <Chip tone={TONE[n.type] || 'neutral'}>{LABEL[n.type] || n.type}</Chip>
            </div>
            <span className="text-sm text-muted">{n.body}</span>
            <span className="text-xs text-muted">{new Date(n.created_at).toLocaleString()}</span>
          </div>
        ))}
      </Card>
    </div>
  )
}
