import {
  Activity,
  Bell,
  BellRing,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Pill,
  Heart,
  History,
  LayoutDashboard,
  LogOut,
  Package,
  ScanLine,
  Settings,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import Brand from '../components/Brand.jsx'
import '../components/dashboard.css'
import '../components/caregiver-dashboard.css'
import '../components/patient-dashboard.css'

const roleDetails = {
  patient: {
    label: 'Patient',
    links: [
      { to: '/patient', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/patient/medicines', label: 'My Medicines', icon: ClipboardList, end: true },
      { to: '/patient/add-medicine', label: 'Add Medicine', icon: Pill, end: true },
      { to: '/patient/scan', label: 'Scan Medicine', icon: ScanLine, end: true },
      { to: '/patient/schedule', label: 'Medication Schedule', icon: CalendarDays, end: true },
      { to: '/patient/reminders', label: 'Reminders', icon: BellRing, end: true },
      { to: '/patient/refills', label: 'Refill Management', icon: Package, end: true },
      { to: '/patient/history', label: 'Medication History', icon: History, end: true },
      { to: '/patient/analytics', label: 'Analytics', icon: Activity, end: true },
      { to: '/patient/calendar', label: 'Calendar', icon: CalendarDays, end: true },
      { to: '/patient/profile', label: 'Profile & Settings', icon: UserRound, end: true },
    ],
  },
  caregiver: {
    label: 'Caregiver',
    links: [
      { to: '/caregiver', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/caregiver/patients', label: 'My Patients', icon: UsersRound, end: true },
      { to: '/caregiver/medications', label: 'Medication Management', icon: Pill, end: true },
      { to: '/caregiver/reminders', label: 'Medication Reminders', icon: BellRing, end: true },
      { to: '/caregiver/refills', label: 'Refill Management', icon: Package, end: true },
      { to: '/caregiver/analytics', label: 'Adherence Analytics', icon: Activity, end: true },
      { to: '/caregiver/notifications', label: 'Notifications', icon: Bell, end: true },
      { to: '/caregiver/calendar', label: 'Calendar', icon: CalendarDays, end: true },
      { to: '/caregiver/profile', label: 'Profile & Settings', icon: UserRound, end: true },
    ],
  },
  admin: {
    label: 'Admin space',
    links: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/admin#users', label: 'User management', icon: UsersRound },
      { to: '/admin#activity', label: 'Platform activity', icon: Activity },
      { to: '/admin#settings', label: 'Settings', icon: Settings },
    ],
  },
}

function DashboardLayout({ role, children, dueReminderCount = 0 }) {
  const details = roleDetails[role]
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const initials = user.full_name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  const roleLabel = role === 'admin' ? 'Administrator' : role[0].toUpperCase() + role.slice(1)
  const previewLabel = role === 'patient' ? 'Medication preview' : 'Protected data'
  const accessMessage = {
    patient:
      'Your patient profile, health conditions, medicines, and medication schedules are connected to your account.',
    caregiver:
      'Patient records shown here are limited to your current caregiver assignments.',
    admin:
      'User and caregiver-assignment management uses protected backend records. Platform analytics and reminders remain preview-only.',
  }[role]

  useEffect(() => {
    if (!location.hash) return undefined

    const targetId = decodeURIComponent(location.hash.slice(1))
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [location.hash, location.pathname])

  async function handleLogout() {
    try {
      await logout()
      navigate('/login', {
        replace: true,
        state: { message: 'You have securely signed out.' },
      })
    } catch {
      navigate('/login', {
        replace: true,
        state: {
          message:
            'You have signed out on this device, but the server could not revoke the token. It remains valid until it expires.',
        },
      })
    }
  }

  return (
    <div
      className={`dashboard-app${role === 'patient' ? ' dashboard-app-patient' : ''}${role === 'caregiver' ? ' dashboard-app-caregiver' : ''}`}
    >
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Brand />
        </div>
        {role === 'patient' || role === 'caregiver' ? (
          <div className={`${role}-sidebar-identity`}>
            <span className="avatar">{initials}</span>
            <span>
              <strong>{user.full_name}</strong>
              <small>{roleLabel}</small>
            </span>
          </div>
        ) : (
          <p className="sidebar-label">{details.label}</p>
        )}
        <nav className="sidebar-nav" aria-label={`${details.label} navigation`}>
          {details.links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              className={({ isActive }) => {
                const [path, hash] = to.split('#')
                const isHashActive =
                  Boolean(hash) &&
                  location.pathname === path &&
                  location.hash === `#${hash}`
                const isPathActive =
                  !hash &&
                  isActive &&
                  (!end || location.hash === '')
                return `sidebar-link${isHashActive || isPathActive ? ' sidebar-link-active' : ''}`
              }}
              key={to}
              to={to}
              end={end}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        {role === 'patient' || role === 'caregiver' ? (
          <button
            className={role === 'patient' ? 'patient-sidebar-logout' : 'caregiver-sidebar-logout'}
            type="button"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        ) : (
          <>
            <div className="sidebar-help">
              <span className="help-icon"><Heart size={17} /></span>
              <strong>Need a hand?</strong>
              <p>Help and support are coming soon.</p>
              <span className="help-coming">Coming soon</span>
            </div>
            <div className="sidebar-user">
              <span className="avatar">{initials}</span>
              <span className="sidebar-user-copy">
                <strong>{user.full_name}</strong>
                <small>{roleLabel}</small>
              </span>
              <button
                className="sidebar-logout-button"
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={17} />
              </button>
            </div>
          </>
        )}
      </aside>

      <div className="dashboard-content">
        <header className="dashboard-topbar">
          <div className="topbar-mobile-brand"><Brand /></div>
          <div className="topbar-context">
            <ShieldCheck size={16} />
            <span>
              {role === 'patient'
              ? `Your care dashboard, ${user.full_name}`
              : role === 'caregiver'
                ? `Care dashboard, ${user.full_name}`
                : `Signed in as ${user.full_name}`}
            </span>
          </div>
          <div className="topbar-actions">
            {role === 'admin' && <span className="preview-chip">{previewLabel}</span>}
            {(role === 'patient' || role === 'caregiver') && (
              <button
                className="topbar-icon notification-button"
                type="button"
                aria-label={
                  role === 'patient'
                    ? `${dueReminderCount} due medication reminders`
                    : `${dueReminderCount} caregiver alerts`
                }
                title={role === 'patient' ? 'Due medication reminders' : 'Care alerts'}
                onClick={() =>
                  navigate(role === 'patient' ? '/patient#today-schedule' : '/caregiver#alerts')
                }
              >
                <BellRing size={19} />
                <span className="notification-count">{dueReminderCount}</span>
              </button>
            )}
            {role === 'patient' || role === 'caregiver' ? (
              <div className="profile-menu">
                <button
                  className="profile-menu-trigger"
                  type="button"
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setProfileMenuOpen((open) => !open)}
                >
                  <span className="avatar avatar-small">{initials}</span>
                  <span className="profile-menu-user">
                    <strong>{user.full_name}</strong>
                    <small>{roleLabel}</small>
                  </span>
                  <ChevronDown size={16} />
                </button>
                {profileMenuOpen && (
                  <div className="profile-menu-popover" role="menu">
                    <NavLink
                      to={role === 'patient' ? '/patient/profile' : '/caregiver/profile'}
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                    >
                      <UserRound size={16} /> My Profile
                    </NavLink>
                    <NavLink
                      to={role === 'patient' ? '/patient/profile' : '/caregiver/profile'}
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                    >
                      <Settings size={16} /> Settings
                    </NavLink>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        void handleLogout()
                      }}
                    >
                      <LogOut size={16} /> Logout
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <span className="avatar avatar-small">{initials}</span>
            )}
          </div>
        </header>
        <main className="dashboard-main">
          {role !== 'patient' && (
            <div className="demo-banner">
              <ShieldCheck size={17} />
              <span>{accessMessage}</span>
            </div>
          )}
          {children}
          <footer className="dashboard-footer">
            <span>© 2026 PillSync</span>
            <span>Designed for thoughtful everyday care</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default DashboardLayout
