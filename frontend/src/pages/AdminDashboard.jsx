import { useCallback, useEffect, useState } from 'react'
import api, { errorMessage } from '../api'
import { EmptyState } from '../components/decor'
import { Alert, Button, Card, Initials, PageHeader, Stat } from '../components/ui'

const ROLE_CHIP = { patient: 'bg-[#efeafd] text-[#6d4fd1]', caregiver: 'bg-[#ffe4e8] text-[#be123c]', admin: 'bg-[#dcfce7] text-[#15803d]' }

const select = 'h-12 rounded-xl border-[1.5px] border-field bg-white px-3 text-[15px]'

export default function AdminDashboard() {
  const [users, setUsers] = useState([])
  const [patients, setPatients] = useState([])
  const [caregivers, setCaregivers] = useState([])
  const [assignments, setAssignments] = useState([])
  const [pick, setPick] = useState({ caregiver_id: '', patient_id: '' })
  const [msg, setMsg] = useState({ kind: 'error', text: '' })

  const load = useCallback(async () => {
    try {
      const [u, p, c, a] = await Promise.all([
        api.get('/admin/users'), api.get('/admin/patients'), api.get('/admin/caregivers'), api.get('/admin/assignments'),
      ])
      setUsers(u.data); setPatients(p.data); setCaregivers(c.data); setAssignments(a.data)
    } catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }) }
  }, [])

  useEffect(() => { load() }, [load])

  const assign = async (e) => {
    e.preventDefault()
    setMsg({ kind: 'error', text: '' })
    try {
      await api.post('/admin/assignments', { caregiver_id: Number(pick.caregiver_id), patient_id: Number(pick.patient_id) })
      setMsg({ kind: 'ok', text: 'Caregiver assigned.' })
      load()
    } catch (err) { setMsg({ kind: 'error', text: errorMessage(err) }) }
  }
  const unassign = async (id) => { await api.delete(`/admin/assignments/${id}`); load() }
  const toggleActive = async (u) => { await api.patch(`/admin/users/${u.id}/active`, { is_active: !u.is_active }); load() }

  return (
    <div className="flex flex-col gap-7">
      <PageHeader eyebrow="Administrator" title="Admin console" subtitle="Manage accounts and connect caregivers with patients." />
      <Alert kind={msg.kind}>{msg.text}</Alert>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Total users" value={users.length} icon="users" tone="sky" />
        <Stat label="Patients" value={patients.length} icon="pill" tone="violet" />
        <Stat label="Caregivers" value={caregivers.length} icon="shield" tone="red" />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Card title="All users" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <thead><tr className="text-left text-muted"><th className="p-2 font-semibold">Name</th><th className="p-2 font-semibold">Email</th><th className="p-2 font-semibold">Role</th><th className="p-2 font-semibold">Status</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t border-line">
                    <td className="p-3"><span className="flex items-center gap-3"><Initials name={u.full_name} size="size-9" /><b>{u.full_name}</b></span></td>
                    <td className="p-3 text-[#33433f]">{u.email}</td>
                    <td className="p-3"><span className={`rounded-full px-3 py-1 text-[13px] font-bold capitalize ${ROLE_CHIP[u.role]}`}>{u.role}</span></td>
                    <td className="p-3">
                      {u.role === 'admin' ? <span className="text-muted">Admin</span> : (
                        <button onClick={() => toggleActive(u)} className={`rounded-full px-3 py-1 text-[13px] font-semibold ${u.is_active ? 'bg-[#d1fae5] text-[#047857]' : 'bg-[#ffe4e8] text-[#be123c]'}`}>
                          {u.is_active ? 'Active' : 'Deactivated'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Assign caregiver">
          <form onSubmit={assign} className="flex flex-col gap-3.5">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Caregiver
              <select required className={select} value={pick.caregiver_id} onChange={(e) => setPick({ ...pick, caregiver_id: e.target.value })}>
                <option value="">Select caregiver</option>
                {caregivers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">Patient
              <select required className={select} value={pick.patient_id} onChange={(e) => setPick({ ...pick, patient_id: e.target.value })}>
                <option value="">Select patient</option>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
              </select>
            </label>
            <Button type="submit">Assign</Button>
          </form>
        </Card>
      </div>
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-extrabold">Current assignments</h2>
        {!assignments.length && <EmptyState title="No assignments yet" text="Pick a caregiver and a patient above to connect them." />}
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-3xl border border-line bg-white p-4 shadow-[0_14px_34px_-14px_rgba(60,40,140,0.2)]">
              <Initials name={a.caregiver_name} />
              <div className="flex flex-1 flex-col text-[15px]"><b>{a.caregiver_name}</b><span className="text-[13px] text-muted">looks after</span><b>{a.patient_name}</b></div>
              <Initials name={a.patient_name} />
              <button onClick={() => unassign(a.id)} className="rounded-xl bg-[#ffe4e8] px-3 py-2 text-sm font-bold text-[#be123c] hover:brightness-95">Remove</button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
