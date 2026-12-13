import { useLocation } from 'react-router-dom'

import {
  Menu,
  ShieldCheck,
} from 'lucide-react'

import useAuth from '../hooks/useAuth'

import {
  navigationItems,
} from '../utils/navigation'


export default function Header({
  onMenuClick,
  menuButtonRef,
  sidebarOpen,
}) {
  const { user } = useAuth()

  const location = useLocation()


  const currentPage =
    navigationItems[user.role]?.find(
      (item) => item.path === location.pathname
    )


  const pageTitle =
    user.role === 'caregiver' &&
    location.pathname.startsWith('/caregiver/patients/')
      ? 'Patient Details'
      : currentPage?.label || 'Dashboard'


  const initials = (user.full_name || 'User')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => name[0])
    .join('')
    .toUpperCase()


  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-6 lg:px-8">

      <div className="flex min-w-0 items-center gap-2 sm:gap-3">

        <button
          ref={menuButtonRef}
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation"
          aria-expanded={sidebarOpen}
          aria-controls="dashboard-sidebar"
          className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu size={24} />
        </button>

        <div className="min-w-0">

          <p className="text-xs font-medium capitalize text-slate-400">
            {user.role} portal
          </p>

          <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
            {pageTitle}
          </h1>

        </div>

      </div>


      <div className="flex shrink-0 items-center gap-3">

        <div className="hidden items-center gap-2 rounded-full bg-teal-50 px-3 py-2 text-xs font-medium text-teal-700 md:flex">

          <ShieldCheck size={16} />

          Active session

        </div>

        <div className="hidden h-9 w-px bg-slate-200 md:block" />

        <div className="flex items-center gap-3">

          <div
            title={user.full_name}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-700 sm:h-11 sm:w-11"
          >
            {initials}
          </div>

          <div className="hidden max-w-40 sm:block">

            <p className="truncate text-sm font-semibold text-slate-800">
              {user.full_name}
            </p>

            <p className="text-xs capitalize text-slate-500">
              {user.role}
            </p>

          </div>

        </div>

      </div>

    </header>
  )
}