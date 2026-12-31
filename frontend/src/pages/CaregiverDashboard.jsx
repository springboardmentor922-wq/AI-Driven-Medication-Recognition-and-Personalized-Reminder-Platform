import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage } from '../api'
import { EmptyState } from '../components/decor'
import Icon from '../components/icons'
import { Alert, Initials, PageHeader, Stat } from '../components/ui'

const age = (dob) => (dob ? Math.floor((Date.now() - new Date(dob)) / 31557600000) : null)
const BANNER = ['from-[#7c3aed] to-[#c084fc]', 'from-[#f43f5e] to-[#fb923c]', 'from-[#0284c7] to-[#38bdf8]', 'from-[#059669] to-[#6ee7b7]']
const CHIP = ['bg-[#efeafd] text-[#6d4fd1]', 'bg-[#ffe4e8] text-[#be123c]', 'bg-[#e0f2fe] text-[#0369a1]', 'bg-[#dcfce7] text-[#15803d]', 'bg-[#fef3c7] text-[#b45309]']

export default function CaregiverDashboard() {
  const [me, setMe] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/caregivers/me').then((r) => setMe(r.data)).catch((e) => setError(errorMessage(e)))
  }, [])

  if (error) return <Alert>{error}</Alert>
  if (!me) return <p className="text-muted">Loading…</p>

  const complete = me.patients.filter((p) => p.date_of_birth && p.contact_number).length
  const withConditions = me.patients.filter((p) => p.conditions.length).length

  return (
    <div className="flex flex-col gap-7">
      <PageHeader eyebrow="Caregiver space" title={`Hello, ${me.full_name.split(' ')[0]}`} subtitle="You can view the patients assigned to you. You see only them." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Assigned patients" value={me.patients.length} icon="users" tone="violet" />
        <Stat label="Profiles up to date" value={`${complete} of ${me.patients.length}`} icon="check" tone="green" />
        <Stat label="With health conditions" value={withConditions} icon="shield" tone="red" />
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-extrabold">Your patients</h2>
        {!me.patients.length ? (
          <EmptyState title="No patients yet" text="Once an admin assigns patients to you, they will show up here as cards." />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {me.patients.map((p, i) => (
              <article key={p.id} className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_14px_34px_-14px_rgba(60,40,140,0.25)] transition hover:-translate-y-1">
                <div className={`relative h-20 bg-gradient-to-br ${BANNER[i % BANNER.length]}`}>
                  <div className="absolute -right-4 -top-6 size-24 rounded-full bg-white/20" />
                  <div className="absolute -bottom-3 right-14 size-12 rounded-full bg-white/15" />
                </div>
                <div className="relative -mt-9 flex flex-col gap-3 px-5 pb-5">
                  <Initials name={p.full_name} size="size-[68px]" />
                  <div>
                    <b className="text-lg">{p.full_name}</b>
                    <p className="text-[13px] text-muted">{[age(p.date_of_birth) != null && `${age(p.date_of_birth)} years`, p.contact_number].filter(Boolean).join(' · ') || 'No details added yet'}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {p.conditions.length ? p.conditions.map((c, j) => <span key={c} className={`rounded-full px-3 py-1 text-xs font-bold ${CHIP[j % CHIP.length]}`}>{c}</span>) : <span className="rounded-full bg-[#f1eefc] px-3 py-1 text-xs font-bold text-muted">No conditions</span>}
                  </div>
                  <dl className="grid gap-2 rounded-2xl bg-[#f6f4ff] p-3 text-[13px]">
                    <div className="flex items-center gap-2"><Icon name="user" className="size-4 text-[#7c3aed]" /><dd className="truncate font-semibold">{p.email}</dd></div>
                    <div className="flex items-center gap-2"><Icon name="calendar" className="size-4 text-[#f43f5e]" /><dd className="font-semibold">{p.date_of_birth || 'Date of birth not added'}</dd></div>
                  </dl>
                  <Link to={`/caregiver/patients/${p.id}`} className="flex h-11 items-center justify-center rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#0d9488] text-sm font-bold text-white shadow hover:brightness-110">View adherence and refills</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
