import { useState } from 'react'
import {
  Bell, CalendarDays, ChevronDown, ChevronLeft,
  ChevronRight, CircleHelp, ClipboardList, Heart, HeartPulse,
  LayoutDashboard, LogOut, Menu, Search, Settings,
  ShieldCheck, UserRound, Users, X, Clock3, ArrowUpRight,
  Pill, UserCog, CalendarClock,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import '../App.css'

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function DashboardPage() {
  const { user, logout, enableNotifications, notificationStatus } = useAuth()
  const navigate = useNavigate()
  const [activePage, setActivePage] = useState('Overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [search, setSearch] = useState('')

  const isPatient = user?.role === 'patient'
  const roleLabel = isPatient ? 'Patient' : 'Caregiver'
  const displayName = user?.full_name || user?.name || user?.email?.split('@')[0] || 'User'
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

  const navigation = isPatient
    ? [
        { label: 'Overview', icon: LayoutDashboard },
        { label: 'Medication Management', icon: Pill },
        { label: 'Reminders', icon: CalendarClock },
        { label: 'Appointments', icon: CalendarDays },
      ]
    : [
        { label: 'Overview', icon: LayoutDashboard },
        { label: 'My Patients', icon: Users },
        { label: 'Care Coordination', icon: Heart },
        { label: 'Appointments', icon: CalendarDays },
      ]

  function openProfile() {
    navigate('/profile')
  }

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  function selectPage(label) {
    if (label === 'My Profile') {
      openProfile()
      return
    }
    setActivePage(label)
    setSidebarOpen(false)
  }

  const currentDate = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-icon"><HeartPulse size={23} /></div>
          <div>
            <h2>PillSync</h2>
            <span>HEALTHCARE PLATFORM</span>
          </div>
          <button
            className="close-sidebar"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace-label">MY WORKSPACE</div>

        <nav className="navigation">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={`nav-item ${activePage === label ? 'active' : ''}`}
              onClick={() => selectPage(label)}
            >
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><CircleHelp size={19} /></div>
            <strong>Need assistance?</strong>
            <p>Your connected healthcare workspace is here to help.</p>
            <button onClick={() => selectPage('Help & Support')}>
              Get support <ArrowUpRight size={14} />
            </button>
          </div>

          <button
            className={`nav-item ${activePage === 'Settings' ? 'active' : ''}`}
            onClick={() => selectPage('Settings')}
          >
            <Settings size={19} /><span>Settings</span>
          </button>

          <button
            className="nav-item"
            onClick={() => selectPage('My Profile')}
          >
            <UserCog size={19} /><span>My Profile</span>
          </button>

          <button className="nav-item" onClick={handleLogout}>
            <LogOut size={19} /><span>Sign out</span>
          </button>

          <div className="sidebar-user">
            <div className="avatar">{initials || 'U'}</div>
            <div className="user-details">
              <strong>{displayName}</strong>
              <span>{roleLabel}</span>
            </div>
            <ChevronDown size={16} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>
            <div className="breadcrumb">
              Workspace <ChevronRight size={14} />
              <strong>{activePage}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <label className="search-box">
              <Search size={17} />
              <input
                placeholder="Search workspace..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <kbd>Ctrl K</kbd>
            </label>
            <button
              className="icon-button notification-button"
              type="button"
              aria-label="Enable medicine reminders"
              title={
                notificationStatus === 'enabled'
                  ? 'Medicine reminders are enabled'
                  : notificationStatus === 'registering'
                    ? 'Enabling medicine reminders...'
                    : notificationStatus === 'error'
                      ? 'Notification setup failed. Click to retry'
                      : 'Enable medicine reminders'
              }
              onClick={async () => {
                try {
                  await enableNotifications()
                } catch {
                  // AuthContext handles registration failure status.
                }
              }}
              disabled={notificationStatus === 'registering' || notificationStatus === 'enabled'}
            >
              <Bell size={19} />
            </button>
            <button
              className="topbar-avatar"
              aria-label="Open profile"
              onClick={openProfile}
            >
              {initials || 'U'}
            </button>
          </div>
        </header>

        <div className="page-container">
          <section className="welcome-section">
            <div>
              <div className="eyebrow">
                <span className="live-dot" /> YOUR HEALTH WORKSPACE
              </div>
              <h1>{getGreeting()}, {displayName.split(' ')[0]} <span>✦</span></h1>
              <p>
                {isPatient
                  ? 'Your personal healthcare space, thoughtfully connected.'
                  : 'Stay connected and support the people in your care.'}
              </p>
            </div>
            <div className="date-button">
              <CalendarDays size={17} /> {currentDate}
            </div>
          </section>

          {activePage === 'Overview' ? (
            <>
              <section className="hero-banner">
                <div className="hero-content">
                  <div className="hero-tag">
                    <ShieldCheck size={14} /> SECURE HEALTHCARE WORKSPACE
                  </div>
                  <h2>
                    {isPatient
                      ? <>Your health journey,<br />all in one place.</>
                      : <>Better care begins<br />with staying connected.</>}
                  </h2>
                  <p>
                    {isPatient
                      ? 'Keep your personal information organised and ready for your healthcare journey.'
                      : 'Manage your caregiver profile and prepare for connected care.'}
                  </p>
                  <button className="hero-button" onClick={openProfile}>
                    Manage my profile <ArrowUpRight size={16} />
                  </button>
                </div>
                <div className="hero-art">
                  <div className="orbit orbit-one" />
                  <div className="orbit orbit-two" />
                  <div className="hero-heart">
                    <HeartPulse size={76} strokeWidth={1.2} />
                  </div>
                  <div className="floating-card card-top">
                    <ShieldCheck size={18} /> <span>Secure profiles</span>
                  </div>
                  <div className="floating-card card-bottom">
                    <Heart size={18} /> <span>Connected care</span>
                  </div>
                </div>
              </section>

              <section className="section-heading">
                <div>
                  <h2>Your workspace</h2>
                  <p>Your account and available platform features.</p>
                </div>
                <button className="text-button" onClick={openProfile}>
                  View profile <ArrowUpRight size={15} />
                </button>
              </section>

              <section className="stats-grid">
                <StatCard
                  icon={UserRound}
                  label="Account type"
                  value={roleLabel}
                  note="Your registered role"
                  tone="mint"
                />
                <StatCard
                  icon={ShieldCheck}
                  label="Authentication"
                  value="Active"
                  note="Signed-in session"
                  tone="lavender"
                />
                <StatCard
                  icon={UserCog}
                  label="Profile"
                  value="Available"
                  note="View and update details"
                  tone="blue"
                />
                <StatCard
                  icon={Pill}
                  label="Medication tools"
                  value="Planned"
                  note="Future project milestone"
                  tone="peach"
                />
              </section>

              <section className="content-grid">
                <div className="panel activity-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Milestone 1</h3>
                      <p>Core platform foundation</p>
                    </div>
                    <div className="quick-heading-icon">
                      <ShieldCheck size={17} />
                    </div>
                  </div>
                  <div className="activity-list">
                    <ActivityItem
                      icon={ShieldCheck}
                      tone="mint"
                      title="Secure authentication"
                      detail="Login and role-based access"
                      time="Core foundation"
                    />
                    <ActivityItem
                      icon={UserRound}
                      tone="lavender"
                      title="Profile management"
                      detail="Patient and caregiver profiles"
                      time="Core foundation"
                    />
                    <ActivityItem
                      icon={ClipboardList}
                      tone="blue"
                      title="Database foundation"
                      detail="PostgreSQL-backed data structure"
                      time="Core foundation"
                    />
                  </div>
                </div>

                <div className="panel quick-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Quick actions</h3>
                      <p>Manage your account</p>
                    </div>
                    <div className="quick-heading-icon">
                      <UserCog size={17} />
                    </div>
                  </div>
                  <QuickAction
                    icon={UserRound}
                    title="My profile"
                    detail="View personal information"
                    onClick={openProfile}
                  />
                  <QuickAction
                    icon={Settings}
                    title="Account settings"
                    detail="Settings module planned"
                    onClick={() => selectPage('Settings')}
                  />
                  <QuickAction
                    icon={CalendarDays}
                    title="Appointments"
                    detail="Feature planned for a later milestone"
                    onClick={() => selectPage('Appointments')}
                  />
                </div>
              </section>

              <footer className="page-footer">
                <span>© 2026 PillSync · Healthcare, thoughtfully connected.</span>
                <span><span className="footer-status" /> Platform workspace</span>
              </footer>
            </>
          ) : (
            <section className="panel placeholder-page">
              <div className="placeholder-icon">
                <ClipboardList size={28} />
              </div>
              <h2>{activePage}</h2>
              <p>
                This module is planned for a later PillSync development milestone.
                Your account and profile features are available now.
              </p>
              <button className="primary-button" onClick={() => setActivePage('Overview')}>
                <ChevronLeft size={16} /> Back to overview
              </button>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}

function StatCard({ icon: Icon, label, value, note, tone }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone}`}><Icon size={20} /></div>
      <span className="stat-label">{label}</span>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </div>
  )
}

function ActivityItem({ icon: Icon, tone, title, detail, time }) {
  return (
    <div className="activity-item">
      <div className={`activity-icon ${tone}`}><Icon size={18} /></div>
      <div className="activity-copy">
        <strong>{title}</strong>
        <span>{detail}</span>
        <small><Clock3 size={12} /> {time}</small>
      </div>
    </div>
  )
}

function QuickAction({ icon: Icon, title, detail, onClick }) {
  return (
    <button className="quick-action" onClick={onClick}>
      <div className="quick-action-icon"><Icon size={18} /></div>
      <div><strong>{title}</strong><span>{detail}</span></div>
      <ChevronRight size={17} />
    </button>
  )
}

export default DashboardPage
