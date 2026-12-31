import Icon, { Logo } from './icons'
import { PillCluster } from './decor'

const FEATURES = [['bell', 'Reminders that reach you on time', 'from-[#fb7185] to-[#fb923c]'], ['users', 'Caregivers who help you stay on track', 'from-[#38bdf8] to-[#6366f1]'], ['chart', 'A clear history of every dose', 'from-[#34d399] to-[#0d9488]']]

export default function AuthShell({ headline, sub, children }) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <div className="relative flex flex-col justify-between gap-10 overflow-hidden bg-gradient-to-br from-[#2b1d6e] via-[#4c2fb8] to-[#0f766e] p-8 text-white md:w-1/2 md:p-14">
        <div className="pointer-events-none absolute -left-24 -top-24 size-80 rounded-full bg-[#fb7185]/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 size-96 rounded-full bg-[#34d399]/30 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <Logo className="size-11" />
          <span className="text-2xl font-extrabold tracking-tight">PillSync</span>
        </div>
        <div className="relative flex max-w-md flex-col gap-6">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">{headline}</h1>
          <p className="text-lg leading-relaxed text-white/85">{sub}</p>
          <div className="hidden flex-col gap-3 md:flex">
            {FEATURES.map(([i, t, g]) => (
              <div key={t} className="flex items-center gap-3 text-[15px] font-semibold"><span className={`flex size-10 items-center justify-center rounded-2xl bg-gradient-to-br shadow-md ${g}`}><Icon name={i} className="size-5" /></span>{t}</div>
            ))}
          </div>
        </div>
        <div className="relative hidden h-44 md:block">
          <PillCluster className="absolute inset-0 floaty" />
          <div className="absolute bottom-0 right-0 flex items-center gap-3 rounded-3xl bg-white p-3 pr-5 text-ink shadow-2xl">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#c084fc] text-white"><Icon name="clock" /></span>
            <div className="flex flex-col"><span className="text-[11px] font-bold uppercase tracking-wider text-muted">Next dose</span><b className="text-sm">8:00 AM &middot; Vitamin D</b></div>
          </div>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center px-6 py-12">{children}</div>
    </div>
  )
}
