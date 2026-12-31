import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage } from '../api'
import { PageHeader, Alert, Button, Card, Field } from '../components/ui'

const COMMON = ['Blood pressure', 'Diabetes', 'Thyroid', 'Heart condition', 'Asthma']

export default function PatientProfile() {
  const [form, setForm] = useState(null)
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.get('/patients/me')
      .then(({ data }) => {
        setEmail(data.email)
        setForm({ full_name: data.full_name, date_of_birth: data.date_of_birth || '', contact_number: data.contact_number || '', conditions: data.conditions })
      })
      .catch((e) => setError(errorMessage(e)))
  }, [])

  if (!form) return error ? <Alert>{error}</Alert> : <p className="text-muted">Loading…</p>

  const set = (k) => (e) => { setSaved(false); setForm({ ...form, [k]: e.target.value }) }
  const toggle = (c) => {
    setSaved(false)
    setForm({ ...form, conditions: form.conditions.includes(c) ? form.conditions.filter((x) => x !== c) : [...form.conditions, c] })
  }
  const all = [...COMMON, ...form.conditions.filter((c) => !COMMON.includes(c))]

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      await api.put('/patients/me', { ...form, date_of_birth: form.date_of_birth || null, contact_number: form.contact_number || null })
      setSaved(true)
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader eyebrow="Your details" title="My profile" subtitle="Keep your details current so your caregiver can help." />
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <Alert>{error}</Alert>
          {saved && <Alert kind="ok">Profile saved.</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="full_name" label="Full name" value={form.full_name} onChange={set('full_name')} required minLength={2} />
            <Field id="dob" type="date" label="Date of birth" value={form.date_of_birth} onChange={set('date_of_birth')} max={new Date().toISOString().slice(0, 10)} />
            <Field id="phone" type="tel" label="Contact number" value={form.contact_number} onChange={set('contact_number')} />
            <Field id="email" label="Email address" value={email} readOnly />
          </div>
          <div className="flex flex-col gap-2.5">
            <span className="text-sm font-semibold">Basic health conditions</span>
            <div className="flex flex-wrap gap-2.5">
              {all.map((c) => {
                const on = form.conditions.includes(c)
                return (
                  <button type="button" key={c} aria-pressed={on} onClick={() => toggle(c)}
                    className={`min-h-11 rounded-full border-2 px-4 text-sm font-semibold ${on ? 'border-brand bg-brand-soft' : 'border-field bg-white'}`}>{c}</button>
                )
              })}
            </div>
            <span className="text-[13px] text-muted">Tap to add or remove. Your email cannot be changed here.</span>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
            <Link to="/patient" className="inline-flex h-12 items-center rounded-xl border-[1.5px] border-field px-6 text-[15px] font-semibold text-[#33433f]">Back</Link>
          </div>
        </form>
      </Card>
    </div>
  )
}
