import { useEffect, useState } from 'react'
import api, { errorMessage } from '../api'
import { PageHeader, Alert, Button, Card, Field, Initials } from '../components/ui'

export default function CaregiverProfile() {
  const [me, setMe] = useState(null)
  const [form, setForm] = useState({ full_name: '', contact_number: '' })
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.get('/caregivers/me')
      .then(({ data }) => { setMe(data); setForm({ full_name: data.full_name, contact_number: data.contact_number || '' }) })
      .catch((e) => setError(errorMessage(e)))
  }, [])

  if (!me) return error ? <Alert>{error}</Alert> : <p className="text-muted">Loading…</p>

  const set = (k) => (e) => { setSaved(false); setForm({ ...form, [k]: e.target.value }) }
  const submit = async (e) => {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      const { data } = await api.put('/caregivers/me', { full_name: form.full_name, contact_number: form.contact_number || null })
      setMe(data); setSaved(true)
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageHeader eyebrow="Your details" title="My profile" subtitle="Your contact details and the patients you look after." />
      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Alert>{error}</Alert>
            {saved && <Alert kind="ok">Profile saved.</Alert>}
            <Field id="n" label="Full name" value={form.full_name} onChange={set('full_name')} required minLength={2} />
            <Field id="e" label="Email address" value={me.email} readOnly />
            <Field id="p" type="tel" label="Contact number" value={form.contact_number} onChange={set('contact_number')} />
            <Button type="submit" disabled={busy} className="self-start">{busy ? 'Saving…' : 'Save changes'}</Button>
          </form>
        </Card>
        <Card title="Assigned patients">
          {!me.patients.length && <p className="text-sm text-muted">No patients assigned yet.</p>}
          {me.patients.map((p) => (
            <div key={p.id} className="flex items-center gap-3 border-t border-line py-3">
              <Initials name={p.full_name} />
              <div><b className="block text-[15px]">{p.full_name}</b><span className="text-[13px] text-muted">{p.conditions.join(', ') || 'No conditions'}</span></div>
            </div>
          ))}
          <p className="pt-2 text-[13px] text-muted">Only an admin can change assignments.</p>
        </Card>
      </div>
    </div>
  )
}
