import { Link } from 'react-router-dom'

import {
  HeartPulse,
  ShieldCheck,
  UserRound,
  Fingerprint,
  Users,
  ArrowUpRight,
  CheckCircle2,
} from 'lucide-react'

import useAuth from '../hooks/useAuth'

import StatCard from '../components/StatCard'

import {
  navigationItems,
} from '../utils/navigation'


const roleContent = {

  patient: {
    title: 'Your health comes first.',
    description:
      'Manage your personal health information and stay organized with PillSync.',
    icon: HeartPulse,
  },

  caregiver: {
    title: 'Supporting better healthcare.',
    description:
      'Stay connected with your assigned patients and help manage their care.',
    icon: Users,
  },

  admin: {
    title: 'Manage PillSync with confidence.',
    description:
      'Manage user accounts, patient profiles and caregiver assignments.',
    icon: ShieldCheck,
  },
}


export default function DashboardHome() {
  const { user } = useAuth()

  const content = roleContent[user.role]

  const WelcomeIcon = content.icon

  const quickActions =
    navigationItems[user.role].filter(
      (item) => item.label !== 'Dashboard'
    )


  const today = new Date().toLocaleDateString(
    'en-IN',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }
  )


  return (
    <div className="space-y-7">

      {/* Welcome heading */}

      <div className="flex flex-wrap items-end justify-between gap-4">

        <div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Welcome, {user.full_name}!
          </h1>

          <p className="mt-2 text-sm text-slate-500 sm:text-base">
            Here is your PillSync workspace.
          </p>

        </div>

        <p className="text-sm text-slate-500">
          {today}
        </p>

      </div>


      {/* Welcome banner */}

      <section className="relative overflow-hidden rounded-2xl bg-linear-to-r from-teal-800 to-teal-600 p-6 text-white shadow-sm sm:p-8">

        <div className="pointer-events-none absolute -right-12 -top-20 h-72 w-72 rounded-full bg-white/5" />

        <div className="pointer-events-none absolute -bottom-20 right-24 h-56 w-56 rounded-full bg-white/5" />


        <div className="relative flex items-center justify-between gap-6">

          <div className="max-w-xl">

            <p className="text-xs font-semibold uppercase tracking-widest text-teal-200">

              {user.role} portal

            </p>

            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              {content.title}
            </h2>

            <p className="mt-3 max-w-lg text-sm leading-relaxed text-teal-100 sm:text-base">
              {content.description}
            </p>

          </div>


          <div className="hidden rounded-full bg-white/10 p-7 sm:block">

            <WelcomeIcon
              size={65}
              strokeWidth={1.5}
            />

          </div>

        </div>

      </section>


      {/* Account statistics */}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">

        <StatCard
          title="Account Status"
          value={
            user.is_active
              ? 'Active'
              : 'Inactive'
          }
          description="Current account status"
          icon={ShieldCheck}
          color="green"
        />


        <StatCard
          title="Account Role"
          value={user.role}
          description="Your PillSync access level"
          icon={UserRound}
          color="blue"
        />


        <StatCard
          title="User ID"
          value={`#${user.id}`}
          description="Your unique account identifier"
          icon={Fingerprint}
          color="violet"
        />

      </div>


      {/* Quick actions */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <h2 className="text-lg font-semibold text-slate-900">
          Quick Actions
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Access your frequently used sections.
        </p>


        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">

          {quickActions.map((item) => (

            <Link
              key={item.path}
              to={item.path}
              className="group flex items-center gap-4 rounded-xl border border-slate-200 p-4 transition hover:border-teal-300 hover:bg-teal-50"
            >

              <div className="rounded-xl bg-teal-50 p-3 text-teal-600">

                <item.icon size={23} />

              </div>

              <span className="flex-1 text-sm font-semibold text-slate-700 group-hover:text-teal-700">

                {item.label}

              </span>

              <ArrowUpRight
                size={18}
                className="text-slate-400 group-hover:text-teal-600"
              />

            </Link>

          ))}

        </div>

      </section>


      {/* Account information */}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex items-center gap-2">

          <CheckCircle2
            size={20}
            className="text-teal-600"
          />

          <h2 className="text-lg font-semibold">
            Account Information
          </h2>

        </div>


        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">

          <div>

            <p className="text-sm text-slate-500">
              Full name
            </p>

            <p className="mt-1 font-medium text-slate-900">
              {user.full_name}
            </p>

          </div>


          <div>

            <p className="text-sm text-slate-500">
              Email address
            </p>

            <p className="mt-1 break-all font-medium text-slate-900">
              {user.email}
            </p>

          </div>

        </div>

      </section>

    </div>
  )
}