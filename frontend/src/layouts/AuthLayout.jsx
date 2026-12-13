import {
  Pill,
  BellRing,
  HeartPulse,
  Users,
} from 'lucide-react'


const features = [
  {
    icon: BellRing,
    title: 'Smart medicine reminders',
    description: 'Stay on track with your medication schedule.',
  },
  {
    icon: HeartPulse,
    title: 'Medication tracking',
    description: 'Maintain and review your medication history.',
  },
  {
    icon: Users,
    title: 'Caregiver support',
    description: 'Stay connected with your care network.',
  },
]


export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-2">

      {/* Left branding section */}

      <aside className="relative hidden min-h-screen flex-col justify-between overflow-hidden bg-teal-800 p-12 text-white lg:flex">

        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-white/5" />

        <div className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-white/5" />

        <div className="relative flex items-center gap-3">

          <div className="rounded-xl bg-white/15 p-3">
            <Pill size={30} />
          </div>

          <span className="text-3xl font-bold">
            PillSync
          </span>

        </div>


        <div className="relative max-w-lg">

          <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-teal-200">
            Intelligent healthcare management
          </p>

          <h1 className="text-5xl font-bold leading-tight">
            Your health.
            <br />
            Your schedule.
            <br />
            <span className="text-teal-200">
              Your peace of mind.
            </span>
          </h1>

          <p className="mt-5 leading-relaxed text-teal-100">
            A smarter way to organize medications,
            manage your health and stay connected
            with your caregivers.
          </p>


          <div className="mt-10 space-y-6">

            {features.map((feature) => (
              <div
                key={feature.title}
                className="flex items-center gap-4"
              >

                <div className="rounded-xl bg-white/10 p-3">
                  <feature.icon size={24} />
                </div>

                <div>
                  <h2 className="font-semibold">
                    {feature.title}
                  </h2>

                  <p className="mt-1 text-sm text-teal-100">
                    {feature.description}
                  </p>
                </div>

              </div>
            ))}

          </div>

        </div>


        <div className="relative text-sm text-teal-200">
          PillSync © {new Date().getFullYear()}
          <br />
          Intelligent Medication Management Platform
        </div>

      </aside>


      {/* Right form section */}

      <main className="flex min-h-screen items-center justify-center px-6 py-12 sm:px-12">

        <div className="w-full max-w-md">

          <div className="mb-10 flex items-center gap-3 lg:hidden">

            <div className="rounded-xl bg-teal-600 p-3 text-white">
              <Pill size={28} />
            </div>

            <span className="text-3xl font-bold text-teal-700">
              PillSync
            </span>

          </div>

          {children}

        </div>

      </main>

    </div>
  )
}