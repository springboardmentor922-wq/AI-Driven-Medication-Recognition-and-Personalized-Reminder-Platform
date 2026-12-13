import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  HeartPulse,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  UserRound,
  Users,
  X,
  Pill,
  CalendarDays,
  Mail,
  Phone,
  Shield,
  Ban,
  Eye,
  MessageSquare,
} from 'lucide-react'

import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import './AdminLandingPage.css'
import AdminSystemMonitoring from './AdminSystemMonitoring'
import AdminSupportCenter from './AdminSupportCenter'
import AdminSecurityCenter from './AdminSecurityCenter'

const PAGE_SIZE = 10

const number = (value) => Number(value || 0).toLocaleString('en-IN')

const dateLabel = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
}

const initials = (name, email) => {
  const value = (name && name !== email ? name : email) || 'U'
  return value
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

const errorMessage = (error) =>
  error.response?.data?.detail ||
  error.message ||
  'Something went wrong. Please try again.'

function StatCard({ icon: Icon, label, value, note, tone }) {
  return (
    <article className="admin-stat-card">
      <div className={`admin-stat-icon ${tone}`}>
        <Icon size={19} strokeWidth={2} />
      </div>
      <span className="admin-stat-label">{label}</span>
      <strong className="admin-stat-value">{number(value)}</strong>
      <span className="admin-stat-note">{note}</span>
    </article>
  )
}

function RoleBadge({ role }) {
  return (
    <span className={`admin-role-badge ${role || 'unknown'}`}>
      {role || 'Unknown'}
    </span>
  )
}

function StatusBadge({ active }) {
  return (
    <span className={`admin-status-badge ${active ? 'active' : 'inactive'}`}>
      <span />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

function EmptyState({ title, description }) {
  return (
    <div className="admin-empty-state">
      <div><Users size={25} /></div>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  )
}

export default function AdminLandingPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [section, setSection] = useState('overview')
  const [dashboard, setDashboard] = useState(null)
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    pages: 0,
  })

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedUser, setSelectedUser] = useState(null)

  const [dashboardLoading, setDashboardLoading] = useState(true)
  const [usersLoading, setUsersLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)

  const displayName = user?.name || user?.email?.split('@')[0] || 'Administrator'

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true)
    setError('')

    try {
      const response = await api.get('/api/admin/dashboard')
      setDashboard(response.data)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setDashboardLoading(false)
    }
  }, [])

  const loadUsers = useCallback(async (page = 1) => {
    setUsersLoading(true)
    setError('')

    try {
      const params = {
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
        role: role || undefined,
        is_active: statusFilter === ''
          ? undefined
          : statusFilter === 'active',
      }

      const response = await api.get('/api/admin/users', { params })

      setUsers(response.data.items || [])
      setPagination(response.data.pagination || {
        page,
        limit: PAGE_SIZE,
        total: 0,
        pages: 0,
      })
    } catch (err) {
      setError(errorMessage(err))
      setUsers([])
    } finally {
      setUsersLoading(false)
    }
  }, [search, role, statusFilter])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  useEffect(() => {
    if (section !== 'users') return

    const timer = window.setTimeout(() => {
      loadUsers(1)
    }, 300)

    return () => window.clearTimeout(timer)
  }, [section, loadUsers])

  const refreshAll = () => {
    loadDashboard()
    if (section === 'users') loadUsers(pagination.page)
  }

  const openUser = async (id) => {
    setDetailLoading(true)
    setActionError('')
    setSelectedUser(null)

    try {
      const response = await api.get(`/api/admin/users/${id}`)
      setSelectedUser(response.data)
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setDetailLoading(false)
    }
  }

  const toggleUserStatus = async (target) => {
    if (!target) return

    const nextStatus = !target.is_active
    const action = nextStatus ? 'activate' : 'deactivate'

    if (!window.confirm(
      `Are you sure you want to ${action} ${target.email}?`
    )) return

    setActionLoading(true)
    setActionError('')

    try {
      const response = await api.patch(
        `/api/admin/users/${target.id}/status`,
        { is_active: nextStatus }
      )

      const updated = response.data.user

      setUsers((current) =>
        current.map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item
        )
      )

      setSelectedUser((current) =>
        current?.id === updated.id
          ? { ...current, ...updated }
          : current
      )

      await loadDashboard()
      await loadUsers(pagination.page)
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setActionLoading(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const summary = dashboard?.summary || {}

  const roleDistribution = useMemo(() => {
    const total = Number(summary.total_users || 0) || 1

    return [
      {
        label: 'Patients',
        value: Number(summary.patients || 0),
        color: 'patient',
      },
      {
        label: 'Caregivers',
        value: Number(summary.caregivers || 0),
        color: 'caregiver',
      },
      {
        label: 'Administrators',
        value: Number(summary.administrators || 0),
        color: 'administrator',
      },
    ].map((item) => ({
      ...item,
      width: `${(item.value / total) * 100}%`,
    }))
  }, [summary])

  const navigation = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'users', label: 'User management', icon: Users },
    { id: 'monitoring', label: 'System Monitoring', icon: Activity },
    { id: 'support', label: 'Support Center', icon: MessageSquare },
    { id: 'security', label: 'Security Center', icon: ShieldCheck },
  ]

  const openUsers = () => {
    setSection('users')
    setMobileMenu(false)
    setSearchInput('')
    setSearch('')
    setRole('')
    setStatusFilter('')
  }

  const applySearch = (event) => {
    event.preventDefault()
    setSearch(searchInput.trim())
  }

  return (
    <div className="admin-shell">
      {mobileMenu && (
        <button
          className="admin-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setMobileMenu(false)}
        />
      )}

      <aside className={`admin-sidebar ${mobileMenu ? 'open' : ''}`}>
        <div className="admin-brand">
          <div className="admin-brand-mark">
            <HeartPulse size={23} />
          </div>
          <div>
            <strong>PillSync</strong>
            <span>ADMINISTRATION</span>
          </div>
          <button
            className="admin-mobile-close"
            onClick={() => setMobileMenu(false)}
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>

        <div className="admin-nav-label">WORKSPACE</div>

        <nav className="admin-navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`admin-nav-item ${section === id ? 'active' : ''}`}
              onClick={() => {
                setSection(id)
                setMobileMenu(false)
                setError('')
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === 'users' && (
                <span className="admin-nav-count">
                  {number(summary.total_users)}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-security-card">
            <div className="admin-security-icon">
              <ShieldCheck size={19} />
            </div>
            <strong>Secure workspace</strong>
            <p>Administrator access is protected by role-based authentication.</p>
            <span><i /> Protected session</span>
          </div>

          <div className="admin-account">
            <div className="admin-avatar">
              {initials(displayName, user?.email)}
            </div>
            <div className="admin-account-copy">
              <strong>{displayName}</strong>
              <span>Administrator</span>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="admin-logout-icon"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              className="admin-menu-button"
              onClick={() => setMobileMenu(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>
            <div className="admin-breadcrumb">
              <span>Workspace</span>
              <span>/</span>
              <strong>
                {section === 'overview' ? 'Overview' : section === 'monitoring' ? 'System Monitoring' : section === 'support' ? 'Support Center' : section === 'security' ? 'Security Center' : 'User management'}
              </strong>
            </div>
          </div>

          <div className="admin-topbar-right">
            <span className="admin-topbar-secure">
              <Shield size={14} /> Secure admin session
            </span>
            <div className="admin-topbar-avatar">
              {initials(displayName, user?.email)}
            </div>
          </div>
        </header>

        <div className="admin-page">
          {section === 'overview' ? (
            <>
              <section className="admin-welcome">
                <div>
                  <div className="admin-eyebrow">
                    <span /> PILL SYNC CONTROL CENTER
                  </div>
                  <h1>Good to see you, {displayName.split(' ')[0]}.</h1>
                  <p>Here's what's happening across your platform today.</p>
                </div>
                <button
                  className="admin-refresh-button"
                  onClick={refreshAll}
                  disabled={dashboardLoading}
                >
                  <RefreshCw
                    size={15}
                    className={dashboardLoading ? 'admin-spin' : ''}
                  />
                  Refresh data
                </button>
              </section>

              {error && (
                <div className="admin-error-banner">
                  <CircleAlert size={17} />
                  <span>{error}</span>
                  <button onClick={loadDashboard}>Retry</button>
                </div>
              )}

              <section className="admin-stats-grid">
                <StatCard
                  icon={Users}
                  label="Total users"
                  value={summary.total_users}
                  note="All registered accounts"
                  tone="green"
                />
                <StatCard
                  icon={UserRound}
                  label="Patients"
                  value={summary.patients}
                  note="Patient accounts"
                  tone="violet"
                />
                <StatCard
                  icon={UserCheck}
                  label="Caregivers"
                  value={summary.caregivers}
                  note="Caregiver accounts"
                  tone="blue"
                />
                <StatCard
                  icon={ShieldCheck}
                  label="Active accounts"
                  value={summary.active_users}
                  note={`${number(summary.inactive_users)} inactive accounts`}
                  tone="amber"
                />
              </section>

              <section className="admin-overview-grid">
                <div className="admin-panel admin-platform-panel">
                  <div className="admin-panel-heading">
                    <div>
                      <h2>Platform activity</h2>
                      <p>High-level system usage indicators</p>
                    </div>
                    <span className="admin-panel-icon"><Activity size={18} /></span>
                  </div>

                  <div className="admin-platform-metrics">
                    <div className="admin-platform-metric">
                      <div className="admin-metric-symbol mint"><Pill size={18} /></div>
                      <div>
                        <span>Total medications</span>
                        <strong>{dashboardLoading ? '—' : number(summary.total_medications)}</strong>
                        <small>{number(summary.active_medications)} currently active</small>
                      </div>
                    </div>
                    <div className="admin-platform-metric">
                      <div className="admin-metric-symbol lavender"><Bell size={18} /></div>
                      <div>
                        <span>Reminders created</span>
                        <strong>{dashboardLoading ? '—' : number(summary.total_reminders)}</strong>
                        <small>All recorded reminders</small>
                      </div>
                    </div>
                    <div className="admin-platform-metric">
                      <div className="admin-metric-symbol peach"><CalendarDays size={18} /></div>
                      <div>
                        <span>Appointments</span>
                        <strong>{dashboardLoading ? '—' : number(summary.total_appointments)}</strong>
                        <small>All recorded appointments</small>
                      </div>
                    </div>
                    <div className="admin-platform-metric">
                      <div className="admin-metric-symbol rose"><CircleAlert size={18} /></div>
                      <div>
                        <span>Low-stock medications</span>
                        <strong>{dashboardLoading ? '—' : number(summary.low_stock_medications)}</strong>
                        <small>Active medications with quantity of 5 or less</small>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="admin-panel admin-distribution-panel">
                  <div className="admin-panel-heading">
                    <div>
                      <h2>User distribution</h2>
                      <p>Registered accounts by role</p>
                    </div>
                    <span className="admin-panel-icon"><Users size={18} /></span>
                  </div>

                  <div className="admin-distribution-total">
                    <strong>{dashboardLoading ? '—' : number(summary.total_users)}</strong>
                    <span>Total accounts</span>
                  </div>

                  <div className="admin-distribution-bar">
                    {roleDistribution.map((item) => (
                      <span
                        key={item.color}
                        className={item.color}
                        style={{ width: item.width }}
                      />
                    ))}
                  </div>

                  <div className="admin-distribution-legend">
                    {roleDistribution.map((item) => (
                      <div key={item.label}>
                        <span className={`admin-legend-dot ${item.color}`} />
                        <span>{item.label}</span>
                        <strong>{number(item.value)}</strong>
                      </div>
                    ))}
                  </div>

                  <button className="admin-outline-button" onClick={openUsers}>
                    Manage all users <ChevronRight size={16} />
                  </button>
                </div>
              </section>

              <section className="admin-panel admin-recent-panel">
                <div className="admin-panel-heading">
                  <div>
                    <h2>Recently registered</h2>
                    <p>The latest accounts created on PillSync</p>
                  </div>
                  <button className="admin-text-button" onClick={openUsers}>
                    View all users <ChevronRight size={15} />
                  </button>
                </div>

                {dashboardLoading ? (
                  <div className="admin-loading-state">
                    <LoaderCircle className="admin-spin" size={22} />
                    Loading dashboard data...
                  </div>
                ) : (dashboard?.recent_users || []).length === 0 ? (
                  <EmptyState
                    title="No registered users yet"
                    description="New accounts will appear here."
                  />
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>USER</th>
                          <th>ROLE</th>
                          <th>JOINED</th>
                          <th>STATUS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.recent_users.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <div className="admin-table-user">
                                <span className={`admin-user-avatar ${item.role}`}>
                                  {initials(item.name, item.email)}
                                </span>
                                <span>
                                  <strong>{item.name}</strong>
                                  <small>{item.email}</small>
                                </span>
                              </div>
                            </td>
                            <td><RoleBadge role={item.role} /></td>
                            <td>{dateLabel(item.created_at)}</td>
                            <td><StatusBadge active={item.is_active} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          ) : section === 'monitoring' ? (
            <AdminSystemMonitoring />
      ) : section === 'support' ? (
        <AdminSupportCenter />
      ) : section === 'security' ? (
        <AdminSecurityCenter />
          ) : (
            <>
              <section className="admin-welcome admin-users-welcome">
                <div>
                  <div className="admin-eyebrow">
                    <span /> ACCOUNT DIRECTORY
                  </div>
                  <h1>User management</h1>
                  <p>Review accounts, inspect profiles and manage access.</p>
                </div>
                <button
                  className="admin-refresh-button"
                  onClick={() => loadUsers(pagination.page)}
                  disabled={usersLoading}
                >
                  <RefreshCw
                    size={15}
                    className={usersLoading ? 'admin-spin' : ''}
                  />
                  Refresh
                </button>
              </section>

              {error && (
                <div className="admin-error-banner">
                  <CircleAlert size={17} />
                  <span>{error}</span>
                  <button onClick={() => loadUsers(1)}>Retry</button>
                </div>
              )}

              <section className="admin-users-summary">
                <div>
                  <span>All registered accounts</span>
                  <strong>{number(pagination.total)}</strong>
                </div>
                <div>
                  <span>Active accounts</span>
                  <strong>{number(summary.active_users)}</strong>
                </div>
                <div>
                  <span>Inactive accounts</span>
                  <strong>{number(summary.inactive_users)}</strong>
                </div>
              </section>

              <section className="admin-panel admin-users-panel">
                <div className="admin-panel-heading admin-users-panel-heading">
                  <div>
                    <h2>All users</h2>
                    <p>Search and filter registered PillSync accounts</p>
                  </div>
                  <span className="admin-results-count">
                    {number(pagination.total)} results
                  </span>
                </div>

                <form className="admin-filter-bar" onSubmit={applySearch}>
                  <div className="admin-search-field">
                    <Search size={17} />
                    <input
                      value={searchInput}
                      onChange={(event) => setSearchInput(event.target.value)}
                      placeholder="Search name or email..."
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput('')
                          setSearch('')
                        }}
                        aria-label="Clear search"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <label className="admin-select-field">
                    <SlidersHorizontal size={15} />
                    <select
                      value={role}
                      onChange={(event) => setRole(event.target.value)}
                      aria-label="Filter by role"
                    >
                      <option value="">All roles</option>
                      <option value="patient">Patients</option>
                      <option value="caregiver">Caregivers</option>
                      <option value="admin">Administrators</option>
                    </select>
                    <ChevronDown size={14} />
                  </label>

                  <label className="admin-select-field">
                    <select
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value)}
                      aria-label="Filter by account status"
                    >
                      <option value="">All statuses</option>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                    <ChevronDown size={14} />
                  </label>

                  <button className="admin-search-submit" type="submit">
                    Search
                  </button>
                </form>

                {usersLoading ? (
                  <div className="admin-loading-state admin-users-loading">
                    <LoaderCircle className="admin-spin" size={23} />
                    Loading users...
                  </div>
                ) : users.length === 0 ? (
                  <EmptyState
                    title="No users found"
                    description="Try changing your search or filters."
                  />
                ) : (
                  <>
                    <div className="admin-table-wrap">
                      <table className="admin-table admin-user-management-table">
                        <thead>
                          <tr>
                            <th>USER</th>
                            <th>ROLE</th>
                            <th>JOINED</th>
                            <th>STATUS</th>
                            <th>ACTION</th>
                          </tr>
                        </thead>
                        <tbody>
                          {users.map((item) => (
                            <tr key={item.id}>
                              <td>
                                <div className="admin-table-user">
                                  <span className={`admin-user-avatar ${item.role}`}>
                                    {initials(item.name, item.email)}
                                  </span>
                                  <span>
                                    <strong>{item.name}</strong>
                                    <small>{item.email}</small>
                                  </span>
                                </div>
                              </td>
                              <td><RoleBadge role={item.role} /></td>
                              <td>{dateLabel(item.created_at)}</td>
                              <td><StatusBadge active={item.is_active} /></td>
                              <td>
                                <div className="admin-row-actions">
                                  <button
                                    className="admin-view-button"
                                    onClick={() => openUser(item.id)}
                                    title="View details"
                                  >
                                    <Eye size={15} /> View
                                  </button>
                                  <button
                                    className={`admin-status-action ${item.is_active ? 'deactivate' : 'activate'}`}
                                    onClick={() => toggleUserStatus(item)}
                                    disabled={actionLoading || item.id === user?.id}
                                    title={item.id === user?.id ? 'You cannot deactivate your own account' : ''}
                                  >
                                    {item.is_active
                                      ? <><Ban size={14} /> Disable</>
                                      : <><Check size={14} /> Enable</>}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="admin-pagination">
                      <span>
                        Showing {pagination.total === 0 ? 0 : ((pagination.page - 1) * pagination.limit) + 1}
                        {'–'}
                        {Math.min(pagination.page * pagination.limit, pagination.total)}
                        {' '}of {number(pagination.total)}
                      </span>
                      <div>
                        <button
                          onClick={() => loadUsers(pagination.page - 1)}
                          disabled={pagination.page <= 1 || usersLoading}
                          aria-label="Previous page"
                        >
                          <ChevronLeft size={17} />
                        </button>
                        <strong>{pagination.page} / {Math.max(pagination.pages, 1)}</strong>
                        <button
                          onClick={() => loadUsers(pagination.page + 1)}
                          disabled={pagination.page >= pagination.pages || usersLoading}
                          aria-label="Next page"
                        >
                          <ChevronRight size={17} />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            </>
          )}

          <footer className="admin-footer">
            <span>© {new Date().getFullYear()} PillSync. All rights reserved.</span>
            <span><i /> Administration services connected</span>
          </footer>
        </div>
      </main>

      {(detailLoading || selectedUser) && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !actionLoading) {
              setSelectedUser(null)
              setDetailLoading(false)
            }
          }}
        >
          <section className="admin-user-modal">
            <header>
              <div>
                <span className="admin-modal-kicker">ACCOUNT INFORMATION</span>
                <h2>User details</h2>
              </div>
              <button
                onClick={() => {
                  setSelectedUser(null)
                  setDetailLoading(false)
                  setActionError('')
                }}
                aria-label="Close details"
              >
                <X size={19} />
              </button>
            </header>

            {detailLoading ? (
              <div className="admin-loading-state">
                <LoaderCircle className="admin-spin" size={24} />
                Loading account details...
              </div>
            ) : selectedUser && (
              <>
                <div className="admin-modal-profile">
                  <div className={`admin-modal-avatar ${selectedUser.role}`}>
                    {initials(selectedUser.name, selectedUser.email)}
                  </div>
                  <h3>{selectedUser.name}</h3>
                  <p>{selectedUser.email}</p>
                  <div>
                    <RoleBadge role={selectedUser.role} />
                    <StatusBadge active={selectedUser.is_active} />
                  </div>
                </div>

                <div className="admin-detail-list">
                  <div>
                    <span><Mail size={15} /> Email address</span>
                    <strong>{selectedUser.email}</strong>
                  </div>
                  <div>
                    <span><Shield size={15} /> Account role</span>
                    <strong>{selectedUser.role}</strong>
                  </div>
                  <div>
                    <span><Clock3 size={15} /> Registered</span>
                    <strong>{dateLabel(selectedUser.created_at)}</strong>
                  </div>

                  {selectedUser.profile?.phone && (
                    <div>
                      <span><Phone size={15} /> Phone</span>
                      <strong>{selectedUser.profile.phone}</strong>
                    </div>
                  )}

                  {selectedUser.profile?.date_of_birth && (
                    <div>
                      <span><CalendarDays size={15} /> Date of birth</span>
                      <strong>{dateLabel(selectedUser.profile.date_of_birth)}</strong>
                    </div>
                  )}

                  {selectedUser.profile?.gender && (
                    <div>
                      <span><UserRound size={15} /> Gender</span>
                      <strong>{selectedUser.profile.gender}</strong>
                    </div>
                  )}

                  {selectedUser.profile?.relationship_to_patient && (
                    <div>
                      <span><HeartPulse size={15} /> Relationship</span>
                      <strong>{selectedUser.profile.relationship_to_patient}</strong>
                    </div>
                  )}
                </div>

                {actionError && (
                  <div className="admin-error-banner admin-modal-error">
                    <CircleAlert size={16} />
                    <span>{actionError}</span>
                  </div>
                )}

                <div className="admin-modal-actions">
                  <button
                    className="admin-modal-secondary"
                    onClick={() => setSelectedUser(null)}
                    disabled={actionLoading}
                  >
                    Close
                  </button>
                  <button
                    className={`admin-modal-primary ${selectedUser.is_active ? 'danger' : ''}`}
                    onClick={() => toggleUserStatus(selectedUser)}
                    disabled={
                      actionLoading ||
                      selectedUser.id === user?.id
                    }
                  >
                    {actionLoading ? (
                      <LoaderCircle className="admin-spin" size={16} />
                    ) : selectedUser.is_active ? (
                      <><Ban size={15} /> Deactivate account</>
                    ) : (
                      <><Check size={15} /> Activate account</>
                    )}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
