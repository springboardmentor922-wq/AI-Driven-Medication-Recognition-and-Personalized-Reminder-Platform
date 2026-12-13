import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  HeartPulse,
  LifeBuoy,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './Dashboard.css'

export default function DashboardLayout({
  roleLabel,
  navItems,
  activePage,
  onNavigate,
  children,
}) {
  const { user, logout, enableNotifications, notificationStatus } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const displayName =
    user?.full_name ||
    user?.name ||
    user?.email?.split('@')[0] ||
    'PillSync User'

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  function openProfile() {
    setSidebarOpen(false)
    navigate('/profile')
  }

  return (
    <div className="ps-shell">
      {sidebarOpen && (
        <button
          className="ps-mobile-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`ps-sidebar ${sidebarOpen ? 'ps-sidebar-open' : ''}`}>
        <div className="ps-brand">
          <div className="ps-brand-mark">
            <HeartPulse size={23} strokeWidth={2.3} />
          </div>
          <div className="ps-brand-copy">
            <strong>PillSync</strong>
            <span>CARE, IN SYNC</span>
          </div>
          <button
            className="ps-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="ps-sidebar-caption">WORKSPACE</div>

        <nav className="ps-navigation" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activePage === item.id

            return (
              <button
                key={item.id}
                type="button"
                className={`ps-nav-item ${isActive ? 'ps-nav-active' : ''}`}
                onClick={() => {
                  onNavigate(item.id)
                  setSidebarOpen(false)
                }}
              >
                <Icon size={19} strokeWidth={1.9} />
                <span>{item.label}</span>
                {isActive && <span className="ps-nav-indicator" />}
              </button>
            )
          })}
        </nav>

        <div className="ps-sidebar-spacer" />

        <div className="ps-sidebar-help">
          <div className="ps-help-icon">
            <LifeBuoy size={19} />
          </div>
          <strong>Need a hand?</strong>
          <p>Your care journey matters. We're here to help.</p>
          <span className="ps-help-label">PILLSYNC SUPPORT</span>
        </div>

        <div className="ps-sidebar-footer">
          <button
            type="button"
            className="ps-profile-shortcut"
            onClick={openProfile}
          >
            <span className="ps-avatar">{initials}</span>
            <span className="ps-user-copy">
              <strong>{displayName}</strong>
              <small>{roleLabel}</small>
            </span>
            <UserRound size={17} className="ps-profile-icon" />
          </button>

          <button
            type="button"
            className="ps-logout-button"
            onClick={handleLogout}
          >
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="ps-main">
        <header className="ps-topbar">
          <div className="ps-topbar-left">
            <button
              type="button"
              className="ps-mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>

            <div className="ps-breadcrumb">
              <span>PillSync</span>
              <span className="ps-breadcrumb-divider">/</span>
              <strong>{roleLabel} workspace</strong>
            </div>
          </div>

          <div className="ps-topbar-right">
            <button
              type="button"
              className={`ps-notification-button ${notificationStatus === 'enabled' ? 'ps-notification-enabled' : ''}`}
              aria-label="Enable medicine reminders"
              title={
                notificationStatus === 'enabled'
                  ? 'Medicine reminders are enabled'
                  : notificationStatus === 'registering'
                    ? 'Registering this browser...'
                    : notificationStatus === 'error'
                      ? 'Registration failed. Check browser permissions and Firebase configuration.'
                      : 'Enable medicine reminders'
              }
              onClick={async () => {
                try {
                  await enableNotifications()
                } catch {
                  // AuthContext records the registration failure status.
                }
              }}
              disabled={notificationStatus === 'registering' || notificationStatus === 'enabled'}
            >
              <Bell size={19} />
              <span className="ps-notification-indicator" />
            </button>

            <div className="ps-secure-label">
              <ShieldCheck size={15} />
              <span>Secure workspace</span>
            </div>

            <button
              type="button"
              className="ps-topbar-avatar"
              onClick={openProfile}
              aria-label="Open profile"
              title="My profile"
            >
              {initials}
            </button>
          </div>
        </header>

        <div className="ps-content">
          {children}
        </div>
      </main>
    </div>
  )
}
