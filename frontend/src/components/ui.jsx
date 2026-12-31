import Icon from './icons'

export function Field({ label, id, error, hint, ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <input
        id={id}
        className="h-12 rounded-xl border-[1.5px] border-field bg-white px-3.5 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 read-only:border-line read-only:bg-[#eef3f2] read-only:text-muted"
        {...props}
      />
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
      {error && <span className="text-[13px] font-medium text-red-700">{error}</span>}
    </div>
  )
}

export function Button({ variant = 'primary', className = '', ...props }) {
  const styles =
    variant === 'primary'
      ? 'bg-gradient-to-r from-[#7c3aed] to-[#0f766e] text-white shadow-[0_10px_20px_-10px_rgba(124,58,237,0.7)] hover:brightness-110'
      : 'border-[1.5px] border-field bg-white text-ink hover:bg-canvas'
  return (
    <button
      className={`inline-flex h-12 items-center justify-center rounded-xl px-6 text-[15px] font-bold transition disabled:opacity-60 ${styles} ${className}`}
      {...props}
    />
  )
}

export function Card({ title, children, className = '' }) {
  return (
    <section className={`rounded-3xl border border-line bg-white p-6 shadow-[0_1px_2px_rgba(60,40,140,0.05),0_14px_34px_-14px_rgba(60,40,140,0.22)] ${className}`}>
      {title && <h2 className="mb-4 text-lg font-bold">{title}</h2>}
      {children}
    </section>
  )
}

const TILE = {
  teal: 'from-[#0f766e] to-[#34d399]',
  green: 'from-[#059669] to-[#6ee7b7]',
  amber: 'from-[#f59e0b] to-[#fcd34d]',
  red: 'from-[#f43f5e] to-[#fb923c]',
  violet: 'from-[#7c3aed] to-[#c084fc]',
  sky: 'from-[#0284c7] to-[#38bdf8]',
}

export function Stat({ label, value, note, icon, tone = 'teal' }) {
  return (
    <div className={`relative flex items-center gap-4 overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-[0_14px_30px_-14px_rgba(60,40,140,0.45)] ${TILE[tone]}`}>
      <div className="pointer-events-none absolute -right-5 -top-5 size-24 rounded-full bg-white/15" />
      <div className="pointer-events-none absolute -bottom-8 right-8 size-16 rounded-full bg-white/10" />
      {icon && (
        <div className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/25 backdrop-blur">
          <Icon name={icon} className="size-6" />
        </div>
      )}
      <div className="relative flex min-w-0 flex-col">
        <span className="text-[13px] font-semibold text-white/90">{label}</span>
        <span className="text-3xl font-extrabold leading-tight tracking-tight">{value}</span>
        {note && <span className="text-[13px] text-white/85">{note}</span>}
      </div>
    </div>
  )
}

export function Alert({ kind = 'error', children }) {
  if (!children) return null
  const c = kind === 'error' ? 'bg-red-50 text-red-800 border-red-200' : 'bg-brand-soft text-brand-ink border-brand/30'
  return <div role="alert" className={`rounded-xl border px-4 py-3 text-sm font-medium ${c}`}>{children}</div>
}

const AVATARS = ['from-[#7c3aed] to-[#c084fc]', 'from-[#f43f5e] to-[#fb923c]', 'from-[#0284c7] to-[#38bdf8]', 'from-[#059669] to-[#6ee7b7]', 'from-[#f59e0b] to-[#fb7185]']

export function Initials({ name, size = 'size-11' }) {
  const t = (name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const hue = [...(name || '?')].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATARS.length
  return <div className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-extrabold text-white shadow-md ring-2 ring-white ${AVATARS[hue]}`}>{t}</div>
}

/** Page title block used at the top of every screen. */
export function PageHeader({ eyebrow, title, subtitle, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        {eyebrow && <span className="text-sm font-semibold text-muted">{eyebrow}</span>}
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight md:text-[32px]">{title}</h1>
        {subtitle && <p className="text-[15px] text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </header>
  )
}

export function Select({ label, id, children, error, ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <select id={id} className="h-12 rounded-xl border-[1.5px] border-field bg-white px-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" {...props}>
        {children}
      </select>
      {error && <span className="text-[13px] font-medium text-red-700">{error}</span>}
    </div>
  )
}

export function TextArea({ label, id, ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <textarea id={id} rows={3} className="rounded-xl border-[1.5px] border-field bg-white px-3.5 py-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" {...props} />
    </div>
  )
}

export function Chip({ tone = 'neutral', children }) {
  const tones = {
    ok: 'bg-brand-soft text-brand-ink',
    bad: 'bg-[#fee4e2] text-[#b42318]',
    warn: 'bg-[#fef0c7] text-[#8a4b08]',
    neutral: 'bg-[#eef3f2] text-[#33433f]',
  }
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${tones[tone]}`}>{children}</span>
}

export const STATUS_TONE = { taken: 'ok', missed: 'bad', pending: 'warn', snoozed: 'warn', upcoming: 'neutral', active: 'ok', discontinued: 'neutral' }
export const STATUS_LABEL = { taken: 'Taken', missed: 'Missed', pending: 'Due now', snoozed: 'Snoozed', upcoming: 'Later', active: 'Active', discontinued: 'Discontinued' }

export const todayStr = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD in the browser's timezone

export function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
