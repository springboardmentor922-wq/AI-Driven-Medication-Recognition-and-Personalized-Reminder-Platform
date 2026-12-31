import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import api from '../api'
import { useAuth } from '../auth/AuthContext'
import DueReminders from './DueReminders'
import Icon, { Logo } from './icons'
import { Initials } from './ui'

const NAV = {
  patient: [
    ['/patient', 'Home', 'home', true],
    ['/patient/medicines', 'Medicines', 'pill'],
    ['/patient/schedule', 'Schedule', 'calendar'],
    ['/patient/refills', 'Refills', 'refill'],
    ['/patient/insights', 'Insights', 'chart'],
    ['/patient/history', 'History', 'history'],
    ['/patient/notifications', 'Alerts', 'bell'],
    ['/patient/profile', 'Profile', 'user'],
  ],
  caregiver: [['/caregiver', 'My patients', 'users', true], ['/caregiver/notifications', 'Alerts', 'bell'], ['/caregiver/profile', 'Profile', 'user']],
  admin: [['/admin', 'Users', 'shield', true], ['/admin/analytics', 'Analytics', 'chart'], ['/admin/settings', 'Settings', 'settings']],
}
const ROLE = { patient: 'Patient', caregiver: 'Caregiver', admin: 'Administrator' }

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const [unread, setUnread] = useState(0)
  const ref = useRef(null)

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setMenu(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  useEffect(() => {
    if (user.role === 'admin') return
    const load = () => api.get('/notifications').then((r) => {
      const list = Array.isArray(r.data) ? r.data : r.data.items || []
      setUnread(list.filter((n) => !n.is_read).length)
    }).catch(() => {})
    load()
    const id = setInterval(load, 30000)
    window.addEventListener('pillsync:changed', load)
    return () => { clearInterval(id); window.removeEventListener('pillsync:changed', load) }
  }, [user.role])

  const onLogout = () => { logout(); navigate('/login') }
  const top = ({ isActive }) =>
    `flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-all ${isActive ? 'bg-gradient-to-r from-[#7c3aed] to-[#0d9488] font-bold text-white shadow-md' : 'font-semibold text-muted hover:bg-[#f1eefc] hover:text-ink'}`
  const tab = ({ isActive }) =>
    `relative flex min-w-[4.2rem] flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-[#6d3fe0]' : 'text-muted'}`

  return (
    <div className="min-h-screen pb-24 md:pb-10">
      <header className="sticky top-0 z-30 px-3 pt-3 md:px-6 md:pt-4">
        <div className="mx-auto flex max-w-7xl items-center gap-3 rounded-full border border-white/70 bg-white/80 px-3 py-2 shadow-[0_10px_30px_-12px_rgba(60,40,140,0.3)] backdrop-blur-xl md:px-4">
          <div className="flex items-center gap-2 pr-1">
            <Logo className="size-10" />
            <span className="hidden text-xl font-extrabold tracking-tight text-ink sm:block">Pill<span className="text-[#7c3aed]">Sync</span></span>
          </div>
          <nav className="hidden flex-1 items-center justify-center gap-1 md:flex">
            {NAV[user.role].map(([to, label, icon, end]) => (
              <NavLink key={to} to={to} end={end} className={top}>
                <Icon name={icon} className="size-[18px]" />{label}
                {icon === 'bell' && unread > 0 && <span className="rounded-full bg-[#fb7185] px-1.5 text-[11px] font-extrabold text-white">{unread}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="flex-1 md:hidden" />
          <div className="relative" ref={ref}>
            <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 rounded-full bg-[#f6f4ff] py-1 pl-1 pr-3 hover:bg-[#ece8ff]">
              <Initials name={user.full_name} size="size-9" />
              <span className="hidden text-left leading-tight sm:block"><b className="block text-[13px]">{user.full_name.split(' ')[0]}</b><span className="text-[11px] font-semibold text-[#7c3aed]">{ROLE[user.role]}</span></span>
              <Icon name="chevron" className="size-4 text-muted" />
            </button>
            {menu && (
              <div className="absolute right-0 mt-2 w-56 rounded-3xl border border-line bg-white p-2 shadow-2xl">
                <div className="px-3 py-2"><b className="block truncate">{user.full_name}</b><span className="block truncate text-xs text-muted">{user.email}</span></div>
                <button onClick={onLogout} className="flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-sm font-bold text-[#be123c] hover:bg-[#ffe4e8]"><Icon name="logout" className="size-[18px]" />Log out</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto min-w-0 max-w-7xl p-5 md:px-6 md:py-8"><Outlet /></main>

      <nav className="fixed inset-x-3 bottom-3 z-30 flex overflow-x-auto rounded-3xl border border-white/70 bg-white/90 px-1 shadow-[0_10px_30px_-8px_rgba(60,40,140,0.4)] backdrop-blur-xl md:hidden">
        {NAV[user.role].map(([to, label, icon, end]) => (
          <NavLink key={to} to={to} end={end} className={tab}>
            <Icon name={icon} className="size-6" />
            {label.split(' ')[0]}
            {icon === 'bell' && unread > 0 && <span className="absolute right-3 top-1 rounded-full bg-[#fb7185] px-1.5 text-[10px] font-extrabold text-white">{unread}</span>}
          </NavLink>
        ))}
      </nav>
      {user.role === 'patient' && <DueReminders />}
    </div>
  )
}
