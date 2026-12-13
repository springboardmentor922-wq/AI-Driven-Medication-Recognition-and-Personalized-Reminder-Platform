import {
  Construction,
  ArrowLeft,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import useAuth from '../hooks/useAuth'

import {
  getRoleDashboard,
} from '../utils/roleRoutes'


export default function PagePlaceholder({
  title,
  description,
  phase,
}) {
  const { user } = useAuth()


  return (
    <div>

      <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
        {title}
      </h1>

      <p className="mt-2 text-slate-500">
        {description}
      </p>


      <div className="mt-8 flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">

        <div className="rounded-2xl bg-teal-50 p-5 text-teal-600">

          <Construction size={42} />

        </div>


        <h2 className="mt-6 text-xl font-semibold text-slate-900">
          This page is under development
        </h2>


        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-500">

          This section will become fully functional
          in Phase {phase} of PillSync development.

        </p>


        <Link
          to={getRoleDashboard(user.role)}
          className="mt-7 flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-teal-700"
        >

          <ArrowLeft size={18} />

          Back to Dashboard

        </Link>

      </div>

    </div>
  )
}