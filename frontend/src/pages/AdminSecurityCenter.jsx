import { useCallback, useEffect, useState } from 'react'
import {
  ShieldCheck,
  Users,
  UserCheck,
  UserX,
  RefreshCw,
  Activity,
  Clock3,
  AlertCircle,
} from 'lucide-react'
import api from '../services/api'
import './AdminSecurityCenter.css'

function formatDate(value) {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString()
}

export default function AdminSecurityCenter() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)
    else setLoading(true)

    setError('')

    try {
      const response = await api.get('/api/admin/security/overview')
      setData(response.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load security information.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const summary = data?.summary || {}
  const roles = data?.role_counts || {}
  const recentUsers = data?.recent_users || []

  return (
    <main className="security-center">
      <header className="security-header">
        <div>
          <div className="security-eyebrow">
            <span className="security-live-dot" />
            P I L L S Y N C &nbsp; / &nbsp; SECURITY
          </div>
          <h1>Security Center</h1>
          <p>Account access, role distribution and registration activity.</p>
        </div>

        <button
          className="security-refresh"
          onClick={() => loadData(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw size={16} className={refreshing ? 'security-spin' : ''} />
          Refresh
        </button>
      </header>

      {error && (
        <div className="security-error">
          <AlertCircle size={18} />
          {error}
          <button onClick={() => loadData(true)}>Retry</button>
        </div>
      )}

      {loading ? (
        <div className="security-loading">Loading security overview...</div>
      ) : (
        <>
          <section className="security-stat-grid">
            <article className="security-stat-card">
              <div className="security-icon blue"><Users size={22} /></div>
              <div><span>Total accounts</span><strong>{summary.total_users ?? 0}</strong></div>
            </article>

            <article className="security-stat-card">
              <div className="security-icon green"><UserCheck size={22} /></div>
              <div><span>Active accounts</span><strong>{summary.active_users ?? 0}</strong></div>
            </article>

            <article className="security-stat-card">
              <div className="security-icon orange"><UserX size={22} /></div>
              <div><span>Inactive accounts</span><strong>{summary.inactive_users ?? 0}</strong></div>
            </article>

            <article className="security-stat-card">
              <div className="security-icon purple"><ShieldCheck size={22} /></div>
              <div><span>Account roles</span><strong>{Object.keys(roles).length}</strong></div>
            </article>
          </section>

          <section className="security-two-column">
            <article className="security-panel">
              <div className="security-panel-heading">
                <div className="security-icon green"><Activity size={19} /></div>
                <div>
                  <h2>Role distribution</h2>
                  <p>Accounts grouped by assigned role.</p>
                </div>
              </div>

              {['admin', 'patient', 'caregiver'].map((role) => {
                const count = roles[role] ?? 0
                const total = summary.total_users || 0
                const percentage = total ? (count / total) * 100 : 0

                return (
                  <div className="security-role" key={role}>
                    <div className="security-role-label">
                      <span>{role}</span>
                      <strong>{count}</strong>
                    </div>
                    <div className="security-progress">
                      <span style={{ width: `${percentage}%` }} />
                    </div>
                  </div>
                )
              })}
            </article>

            <article className="security-panel security-access-panel">
              <div className="security-panel-heading">
                <div className="security-icon purple"><ShieldCheck size={19} /></div>
                <div>
                  <h2>Access management</h2>
                  <p>Administrator access overview.</p>
                </div>
              </div>

              <div className="security-access-status">
                <span className="security-status-dot" />
                Role-based access protection
                <strong>Enabled</strong>
              </div>

              <p>
                Account activation and deactivation are managed through
                the existing User Management section.
              </p>

              <div className="security-note">
                <ShieldCheck size={18} />
                Security overview is restricted to administrators.
              </div>
            </article>
          </section>

          <section className="security-panel security-recent">
            <div className="security-panel-heading">
              <div className="security-icon blue"><Clock3 size={19} /></div>
              <div>
                <h2>Recent registrations</h2>
                <p>Latest eight registered accounts.</p>
              </div>
            </div>

            {recentUsers.length === 0 ? (
              <div className="security-empty">No accounts found.</div>
            ) : (
              <div className="security-table-wrap">
                <table className="security-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Registration date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentUsers.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <div className="security-account">
                            <span className="security-avatar">
                              {(user.email || 'U').charAt(0).toUpperCase()}
                            </span>
                            {user.email}
                          </div>
                        </td>
                        <td className="security-capitalize">{user.role}</td>
                        <td>
                          <span className={`security-badge ${user.is_active ? 'active' : 'inactive'}`}>
                            {user.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td>{formatDate(user.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <footer className="security-footer">
        <ShieldCheck size={15} />
        PillSync Security Center · Administrator access only
      </footer>
    </main>
  )
}
