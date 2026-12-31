// Small dependency-free SVG charts in the PillSync colours.
export const C = { violet: '#7c3aed', teal: '#0d9488', coral: '#fb7185', amber: '#f59e0b', sky: '#0ea5e9', grid: '#e9e5fb', ink: '#4b4670' }

const short = (d) => { const x = new Date(d + 'T00:00:00'); return `${x.getDate()}/${x.getMonth() + 1}` }

/** Line chart of adherence % per day (null days are skipped). */
export function TrendChart({ data, height = 200 }) {
  const W = 640, H = height, pad = { l: 34, r: 10, t: 12, b: 26 }
  const pts = data.map((d, i) => ({ i, v: d.adherence, date: d.date }))
  const x = (i) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, data.length - 1)
  const y = (v) => pad.t + (1 - v / 100) * (H - pad.t - pad.b)
  const live = pts.filter((p) => p.v !== null)
  const line = live.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)},${y(p.v)}`).join(' ')
  const area = live.length ? `${line} L${x(live[live.length - 1].i)},${y(0)} L${x(live[0].i)},${y(0)} Z` : ''
  const step = Math.ceil(data.length / 7)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Adherence trend">
      <defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.violet} stopOpacity=".35" /><stop offset="1" stopColor={C.violet} stopOpacity="0" /></linearGradient></defs>
      {[0, 50, 100].map((g) => <g key={g}><line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke={C.grid} /><text x={pad.l - 6} y={y(g) + 4} textAnchor="end" fontSize="11" fill={C.ink}>{g}%</text></g>)}
      {area && <path d={area} fill="url(#tg)" />}
      {line && <path d={line} fill="none" stroke={C.violet} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
      {live.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r="3.5" fill="#fff" stroke={C.violet} strokeWidth="2"><title>{`${p.date}: ${p.v}%`}</title></circle>)}
      {data.map((d, i) => (i % step === 0 || i === data.length - 1) && <text key={i} x={x(i)} y={H - 6} textAnchor={i === data.length - 1 && data.length > 8 ? 'end' : 'middle'} fontSize="11" fill={C.ink}>{short(d.date)}</text>)}
    </svg>
  )
}

/** Stacked bars: taken (teal) + missed (coral) per label. */
export function StackedBars({ data, labelKey = 'date', height = 180, fmt = (v) => v }) {
  const W = 1000, H = height, pad = { l: 28, r: 8, t: 10, b: 26 }
  const max = Math.max(1, ...data.map((d) => d.taken + d.missed))
  const bw = (W - pad.l - pad.r) / data.length
  const step = Math.ceil(data.length / 10)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Doses taken and missed">
      {[0, max].map((g) => <g key={g}><line x1={pad.l} x2={W - pad.r} y1={pad.t + (1 - g / max) * (H - pad.t - pad.b)} y2={pad.t + (1 - g / max) * (H - pad.t - pad.b)} stroke={C.grid} /><text x={pad.l - 5} y={pad.t + (1 - g / max) * (H - pad.t - pad.b) + 4} textAnchor="end" fontSize="11" fill={C.ink}>{g}</text></g>)}
      {data.map((d, i) => {
        const h = (v) => (v / max) * (H - pad.t - pad.b)
        const bx = pad.l + i * bw + bw * 0.18, w = bw * 0.64
        const yb = H - pad.b
        return (
          <g key={i}>
            <rect x={bx} y={yb - h(d.taken)} width={w} height={h(d.taken)} rx="3" fill={C.teal}><title>{`${fmt(d[labelKey])}: ${d.taken} taken, ${d.missed} missed`}</title></rect>
            <rect x={bx} y={yb - h(d.taken) - h(d.missed)} width={w} height={h(d.missed)} rx="3" fill={C.coral} />
            {(i % step === 0) && <text x={bx + w / 2} y={H - 6} textAnchor="middle" fontSize="11" fill={C.ink}>{fmt(d[labelKey])}</text>}
          </g>
        )
      })}
    </svg>
  )
}

/** Horizontal bars with a % value. rows: [{label, value (0-100|null), note}] */
export function HBars({ rows, color = C.violet, plain = false }) {
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm"><b className="truncate">{r.label}</b><span className="shrink-0 text-muted">{r.value === null ? 'no data' : `${r.value}%`}{r.note ? ` · ${r.note}` : ''}</span></div>
          <div className="h-3 overflow-hidden rounded-full bg-[#f1eefc]"><div className="h-full rounded-full" style={{ width: `${r.value ?? 0}%`, background: plain ? color : r.value !== null && r.value < 50 ? C.coral : r.value !== null && r.value < 70 ? C.amber : color }} /></div>
        </div>
      ))}
    </div>
  )
}

/** Ring showing a percentage. */
export function Donut({ value, size = 130, label }) {
  const r = 52, c = 2 * Math.PI * r, v = value ?? 0
  return (
    <svg viewBox="0 0 130 130" width={size} height={size} role="img" aria-label={`${label}: ${value ?? 'no data'}%`}>
      <circle cx="65" cy="65" r={r} fill="none" stroke="#efeafd" strokeWidth="14" />
      <circle cx="65" cy="65" r={r} fill="none" stroke={v >= 85 ? C.teal : v >= 60 ? C.amber : C.coral} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 65 65)" />
      <text x="65" y="70" textAnchor="middle" fontSize="26" fontWeight="800" fill="#1f1b3a">{value === null || value === undefined ? '–' : `${Math.round(v)}%`}</text>
    </svg>
  )
}

/** Calendar heat map: one square per day, colour = adherence. */
export function Heat({ data }) {
  if (!data.length) return null
  const first = new Date(data[0].date + 'T00:00:00')
  const lead = (first.getDay() + 6) % 7
  const cells = [...Array(lead).fill(null), ...data]
  const col = (d) => (d.total === 0 ? '#f3f1fb' : d.adherence >= 100 ? C.teal : d.adherence >= 75 ? '#5eead4' : d.adherence >= 50 ? '#fcd34d' : C.coral)
  return (
    <div>
      <div className="grid grid-flow-col grid-rows-7 gap-1.5 overflow-x-auto pb-1" style={{ gridAutoColumns: '1.6rem' }}>
        {cells.map((d, i) => d ? <div key={i} title={`${d.date}: ${d.total ? `${d.taken}/${d.total} taken` : 'no doses'}`} className="size-6 rounded-md" style={{ background: col(d) }} /> : <div key={i} className="size-6" />)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
        {[['#f3f1fb', 'No doses'], [C.teal, 'All taken'], ['#5eead4', '75%+'], ['#fcd34d', '50%+'], [C.coral, 'Under 50%']].map(([c, t]) => <span key={t} className="flex items-center gap-1"><i className="inline-block size-3 rounded" style={{ background: c }} />{t}</span>)}
      </div>
    </div>
  )
}

/** Tiny bars for daily consumption. */
export function MiniBars({ data, height = 70 }) {
  const max = Math.max(1, ...data.map((d) => d.units))
  return (
    <div className="flex items-end gap-1" style={{ height }}>
      {data.map((d) => <div key={d.date} title={`${d.date}: ${d.units}`} className="flex-1 rounded-t bg-gradient-to-t from-[#7c3aed] to-[#c084fc]" style={{ height: `${Math.max(4, (d.units / max) * 100)}%` }} />)}
    </div>
  )
}
