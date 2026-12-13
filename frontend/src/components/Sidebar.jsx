import { useEffect, useRef } from 'react'
import {
  NavLink,
  useNavigate,
} from 'react-router-dom'

import {
  Pill,
  LogOut,
  X,
  LockKeyhole,
} from 'lucide-react'

import toast from 'react-hot-toast'

import useAuth from '../hooks/useAuth'

import {
  navigationItems,
  upcomingPatientFeatures,
} from '../utils/navigation'


export default function Sidebar({
  isOpen,
  onClose,
}) {
  const { user, logout } = useAuth()

  const navigate = useNavigate()
  const closeButtonRef = useRef(null)

useEffect(() => {
  if (isOpen) {
    closeButtonRef.current?.focus()
  }
}, [isOpen])

  const menuItems =
    navigationItems[user.role] || []


  function handleLogout() {
    logout()

    toast.success('Logged out successfully')

    navigate('/login', { replace: true })
  }


  return (
    <>

      {/* Mobile background overlay */}

      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          aria-hidden="true"
        />
      )}


      {/* Sidebar */}

      <aside
        id="dashboard-sidebar"
  aria-label="Dashboard navigation"
  className={`fixed inset-y-0 left-0 z-50 flex w-64 max-w-[85vw] flex-col border-r border-slate-200 bg-white transition-transform duration-300 lg:visible lg:translate-x-0 ${
    isOpen
      ? 'visible translate-x-0'
      : 'invisible -translate-x-full'
  }`}
>

        {/* Logo */}

        <div className="flex h-20 shrink-0 items-center justify-between border-b border-slate-100 px-6">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-teal-600 p-2.5 text-white">
              <Pill size={26} />
            </div>

            <span className="text-2xl font-bold text-teal-700">
              PillSync
            </span>

          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X size={22} />
          </button>

        </div>


        {/* Navigation */}

        <nav className="flex-1 overflow-y-auto px-4 py-6">

          <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {user.role} workspace
          </p>


          <div className="space-y-1">

            {menuItems.map((item) => (

              <NavLink
                key={item.path}
                to={item.path}
                onClick={onClose}
                end={item.path !== '/caregiver/patients'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
                    isActive
                      ? 'bg-teal-50 text-teal-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >

                <item.icon size={20} />

                <span>{item.label}</span>

              </NavLink>

            ))}

          </div>


          {/* Future patient features */}

          {user.role === 'patient' && (

            <div className="mt-8">

              <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Coming in Milestone 2
              </p>

              <div className="space-y-1">

                {upcomingPatientFeatures.map((item) => (

                  <div
                    key={item.label}
                    className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400"
                  >

                    <item.icon
                      size={19}
                      className="shrink-0"
                    />

                    <span className="flex-1">
                      {item.label}
                    </span>

                    <LockKeyhole size={13} />

                  </div>

                ))}

              </div>

            </div>

          )}

        </nav>


        {/* Bottom section */}

        <div className="shrink-0 border-t border-slate-200 p-4">

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-red-600 transition hover:bg-red-50"
          >

            <LogOut size={20} />

            Logout

          </button>

          <p className="mt-3 px-3 text-xs text-slate-400">
            PillSync · Version 1.0
          </p>

        </div>

      </aside>

    </>
  )
}