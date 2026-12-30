import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  BellRing,
  CheckCircle2,
  Clock3,
  UserRoundPlus,
  UsersRound,
} from 'lucide-react'
import { useAuth } from '../auth/useAuth.js'
import {
  createCaregiverAssignment,
  getAllCaregiverAssignments,
  getAllUsers,
  updateUser,
} from '../api/client.js'
import { MetricCard, PageHeading, Panel, StatusBadge } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import './admin.css'

function AdminDashboardPage() {
  const { user: currentUser, token } = useAuth()
  const [users, setUsers] = useState([])
  const [assignments, setAssignments] = useState([])
  const [patientId, setPatientId] = useState('')
  const [caregiverId, setCaregiverId] = useState('')
  const [editingUserId, setEditingUserId] = useState(null)
  const [editingValues, setEditingValues] = useState({ full_name: '', email: '' })
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isSavingAccount, setIsSavingAccount] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    async function loadManagementData() {
      setError('')
      try {
        const [userRecords, assignmentRecords] = await Promise.all([
          getAllUsers(token),
          getAllCaregiverAssignments(token),
        ])
        if (active) {
          setUsers(userRecords)
          setAssignments(assignmentRecords)
        }
      } catch (requestError) {
        if (active) {
          setError(requestError.message || 'Unable to load administrator data.')
        }
      } finally {
        if (active) setIsLoading(false)
      }
    }

    loadManagementData()
    return () => {
      active = false
    }
  }, [token])

  const userById = useMemo(
    () => new Map(users.map((account) => [account.id, account])),
    [users],
  )
  const patients = users.filter(
    (account) => account.role === 'patient',
  )
  const caregivers = users.filter(
    (account) => account.role === 'caregiver',
  )

  function startEditingAccount(account) {
    setEditingUserId(account.id)
    setEditingValues({
      full_name: account.full_name,
      email: account.email,
    })
    setError('')
    setMessage('')
  }

  async function handleSaveAccount(event, accountId) {
    event.preventDefault()
    setError('')
    setMessage('')
    setIsSavingAccount(true)
    try {
      const updated = await updateUser(token, accountId, editingValues)
      setUsers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setEditingUserId(null)
      setMessage(`Updated account details for ${updated.full_name}.`)
    } catch (requestError) {
      setError(requestError.message || 'Unable to update this account.')
    } finally {
      setIsSavingAccount(false)
    }
  }

  async function handleAssignCaregiver(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setIsSaving(true)
    try {
      await createCaregiverAssignment(token, {
        patient_id: patientId,
        caregiver_id: caregiverId,
      })
      setAssignments(await getAllCaregiverAssignments(token))
      setMessage('Caregiver assigned to patient.')
      setPatientId('')
      setCaregiverId('')
    } catch (requestError) {
      setError(requestError.message || 'Unable to assign this caregiver.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <DashboardLayout role="admin">
      <PageHeading
        eyebrow="Platform administration"
        title={`Welcome, ${currentUser.full_name.split(/\s+/)[0]}`}
        description="Manage user access and caregiver-to-patient assignments."
      />

      <div className="metrics-grid">
        <MetricCard
          label="Registered accounts"
          value={isLoading ? '…' : String(users.length)}
          detail="Loaded from the protected API"
          icon={UsersRound}
          tone="blue"
        />
        <MetricCard
          label="Patients"
          value={isLoading ? '…' : String(patients.length)}
          detail="Database-backed accounts"
          icon={CheckCircle2}
          tone="green"
        />
        <MetricCard
          label="Caregivers"
          value={isLoading ? '…' : String(caregivers.length)}
          detail="Database-backed accounts"
          icon={UserRoundPlus}
          tone="purple"
        />
        <MetricCard
          label="Assignments"
          value={isLoading ? '…' : String(assignments.length)}
          detail="Current care connections"
          icon={BellRing}
          tone="orange"
        />
      </div>

      {error && <Notice variant="error">{error}</Notice>}
      {message && <Notice variant="success">{message}</Notice>}

      <div className="dashboard-grid admin-management-grid">
        <Panel
          title="User accounts"
          subtitle="Review accounts and update their names or email addresses"
          className="users-panel"
          id="users"
        >
          {isLoading ? (
            <p className="admin-empty">Loading user accounts…</p>
          ) : users.length === 0 ? (
            <p className="admin-empty">No user accounts were found.</p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Account</th>
                    <th scope="col">Role</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((account) => (
                    <tr key={account.id}>
                      <td>
                        {editingUserId === account.id ? (
                          <form
                            className="admin-account-edit"
                            onSubmit={(event) => handleSaveAccount(event, account.id)}
                          >
                            <input
                              aria-label="Full name"
                              maxLength={100}
                              required
                              value={editingValues.full_name}
                              onChange={(event) =>
                                setEditingValues((current) => ({
                                  ...current,
                                  full_name: event.target.value,
                                }))
                              }
                            />
                            <input
                              aria-label="Email address"
                              type="email"
                              maxLength={150}
                              required
                              value={editingValues.email}
                              onChange={(event) =>
                                setEditingValues((current) => ({
                                  ...current,
                                  email: event.target.value,
                                }))
                              }
                            />
                            <span className="admin-account-edit-actions">
                              <button
                                className="button button-small"
                                type="submit"
                                disabled={isSavingAccount}
                              >
                                {isSavingAccount ? 'Saving…' : 'Save'}
                              </button>
                              <button
                                className="text-button"
                                type="button"
                                onClick={() => setEditingUserId(null)}
                              >
                                Cancel
                              </button>
                            </span>
                          </form>
                        ) : (
                          <span className="admin-account-cell">
                            <strong>{account.full_name}</strong>
                            <small>{account.email}</small>
                          </span>
                        )}
                      </td>
                      <td>{account.role}</td>
                      <td>
                        <span className="admin-row-actions">
                          <button
                            className="button button-small button-secondary"
                            type="button"
                            onClick={() => startEditingAccount(account)}
                            disabled={editingUserId !== null}
                          >
                            Edit details
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel
          title="Care assignments"
          subtitle="Assign caregivers; this schema does not store assignment revocation status"
        >
          <form className="admin-assignment-form" onSubmit={handleAssignCaregiver}>
            <label>
              Patient
              <select
                required
                value={patientId}
                onChange={(event) => setPatientId(event.target.value)}
              >
                <option value="">Select a patient</option>
                {patients.map((patient) => (
                  <option value={patient.id} key={patient.id}>
                    {patient.full_name} · {patient.email}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Caregiver
              <select
                required
                value={caregiverId}
                onChange={(event) => setCaregiverId(event.target.value)}
              >
                <option value="">Select a caregiver</option>
                {caregivers.map((caregiver) => (
                  <option value={caregiver.id} key={caregiver.id}>
                    {caregiver.full_name} · {caregiver.email}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button button-small"
              type="submit"
              disabled={isLoading || isSaving || !patients.length || !caregivers.length}
            >
              {isSaving ? 'Assigning…' : 'Assign caregiver'}
            </button>
          </form>

          <div className="admin-assignment-list">
            {isLoading ? (
              <p className="admin-empty">Loading assignments…</p>
            ) : assignments.length === 0 ? (
              <p className="admin-empty">No active caregiver assignments.</p>
            ) : (
              assignments.map((assignment) => (
                <div className="admin-assignment-row" key={assignment.id}>
                  <span>
                    <strong>
                      {userById.get(assignment.patient_id)?.full_name ?? 'Patient'}
                    </strong>
                    <small>
                      supported by{' '}
                      {userById.get(assignment.caregiver_id)?.full_name ?? 'Caregiver'}
                    </small>
                  </span>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>

      <div className="dashboard-grid dashboard-grid-equal">
        <Panel title="Audit reminder" subtitle="Access-control guidance">
          <div className="care-summary">
            <span className="care-summary-icon"><Activity size={18} /></span>
            <div>
              <strong>Protected by server authorization</strong>
              <p>
                Every management request is checked against the signed-in
                administrator in the database, not just this page.
              </p>
            </div>
          </div>
        </Panel>
        <Panel title="Platform services" subtitle="Current implementation status">
          <div className="service-health-list">
            <div><span><Activity size={16} /> Account administration</span><StatusBadge tone="green">Connected</StatusBadge></div>
            <div><span><Clock3 size={16} /> Reminder delivery</span><StatusBadge tone="gray">Not connected</StatusBadge></div>
          </div>
        </Panel>
      </div>
    </DashboardLayout>
  )
}

export default AdminDashboardPage
