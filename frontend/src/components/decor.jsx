// Decorative SVG art for the PillSync identity: two-tone capsules, round pills, blobs and illustrations.
export function Capsule({ className = '', a = '#fb7185', b = '#fde68a', style }) {
  return (
    <svg viewBox="0 0 120 48" className={className} style={style} aria-hidden="true">
      <rect width="120" height="48" rx="24" fill={b} />
      <path d="M60 0H96a24 24 0 0 1 0 48H60z" fill={a} />
      <rect x="12" y="8" width="44" height="7" rx="3.5" fill="#fff" opacity=".45" />
    </svg>
  )
}

export function RoundPill({ className = '', color = '#a78bfa', style }) {
  return (
    <svg viewBox="0 0 48 48" className={className} style={style} aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill={color} />
      <rect x="4" y="22" width="40" height="4" fill="#fff" opacity=".5" />
      <ellipse cx="15" cy="14" rx="7" ry="4" fill="#fff" opacity=".35" transform="rotate(-35 15 14)" />
    </svg>
  )
}

/** Floating cluster used behind hero cards and on the login screen. */
export function PillCluster({ className = '' }) {
  return (
    <div className={`pointer-events-none select-none ${className}`} aria-hidden="true">
      <Capsule className="absolute left-0 top-6 w-28 rotate-[-24deg] drop-shadow-lg" a="#fb7185" b="#fde68a" />
      <Capsule className="absolute right-2 top-0 w-24 rotate-[32deg] drop-shadow-lg" a="#34d399" b="#a7f3d0" />
      <RoundPill className="absolute bottom-4 left-10 w-14 drop-shadow-lg" color="#a78bfa" />
      <Capsule className="absolute bottom-0 right-6 w-32 rotate-[-12deg] drop-shadow-lg" a="#38bdf8" b="#e0f2fe" />
      <RoundPill className="absolute right-0 top-24 w-9 drop-shadow" color="#fbbf24" />
    </div>
  )
}

export function EmptyArt({ className = 'w-44' }) {
  return (
    <svg viewBox="0 0 220 150" className={className} aria-hidden="true">
      <ellipse cx="110" cy="132" rx="78" ry="9" fill="#c7d2fe" opacity=".5" />
      <g transform="rotate(-22 70 70)"><rect x="22" y="52" width="104" height="42" rx="21" fill="#fde68a" /><path d="M74 52h31a21 21 0 0 1 0 42H74z" fill="#fb7185" /><rect x="34" y="60" width="38" height="6" rx="3" fill="#fff" opacity=".5" /></g>
      <g transform="rotate(18 150 90)"><rect x="104" y="72" width="92" height="38" rx="19" fill="#a7f3d0" /><path d="M150 72h27a19 19 0 0 1 0 38h-27z" fill="#34d399" /><rect x="114" y="79" width="34" height="6" rx="3" fill="#fff" opacity=".5" /></g>
      <circle cx="168" cy="34" r="14" fill="#a78bfa" /><rect x="154" y="32" width="28" height="3" fill="#fff" opacity=".5" />
      <circle cx="44" cy="112" r="9" fill="#38bdf8" />
      <path d="M96 20l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fbbf24" />
    </svg>
  )
}

export function EmptyState({ title, text, children }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl bg-gradient-to-br from-[#f5f3ff] to-[#ecfdf5] px-6 py-10 text-center">
      <EmptyArt />
      <h3 className="text-xl font-extrabold">{title}</h3>
      {text && <p className="max-w-sm text-[15px] text-muted">{text}</p>}
      {children}
    </div>
  )
}
