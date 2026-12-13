import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Pill,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react'

import api from '../services/api'
import './AnalyticsPage.css'

function formatPercent(value) {
  return `${Number(value || 0).toFixed(1)}%`
}

function KpiCard({ icon: Icon, label, value, note, tone }) {
  return (
    <article className={`an-kpi an-kpi-${tone}`}>
      <div className="an-kpi-top">
        <span>{label}</span>
        <span className="an-kpi-icon"><Icon size={20} /></span>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  )
}

function TrendChart({ data }) {
  const width = 720
  const height = 230
  const left = 34
  const right = 18
  const top = 18
  const bottom = 35
  const chartWidth = width - left - right
  const chartHeight = height - top - bottom

  const points = useMemo(() => {
    if (!data.length) return []

    return data.map((item, index) => {
      const x = data.length === 1
        ? left + chartWidth / 2
        : left + (index / (data.length - 1)) * chartWidth

      const y = top + chartHeight -
        (Math.max(0, Math.min(100, item.adherence)) / 100) * chartHeight

      return { x, y, ...item }
    })
  }, [data])

  const line = points.map(point => `${point.x},${point.y}`).join(' ')

  if (!data.length) {
    return <div className="an-chart-empty">No dose records are available for this period yet.</div>
  }

  return (
    <div className="an-chart-wrap">
      <svg
        className="an-trend-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Medication adherence trend"
      >
        {[0, 25, 50, 75, 100].map(value => {
          const y = top + chartHeight - (value / 100) * chartHeight

          return (
            <g key={value}>
              <line x1={left} y1={y} x2={width - right} y2={y} className="an-grid-line" />
              <text x={left - 9} y={y + 4} textAnchor="end" className="an-axis-label">
                {value}
              </text>
            </g>
          )
        })}

        <polyline points={line} className="an-trend-line" />

        {points.map((point, index) => (
          <g key={point.period}>
            <circle cx={point.x} cy={point.y} r="5" className="an-trend-dot" />
            {(data.length <= 12 || index === 0 || index === data.length - 1) && (
              <text
                x={point.x}
                y={height - 9}
                textAnchor="middle"
                className="an-axis-label"
              >
                {point.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

function BreakdownBar({ taken, missed, snoozed }) {
  const total = taken + missed + snoozed

  if (!total) {
    return <div className="an-bar-empty">No recorded outcomes</div>
  }

  return (
    <div className="an-stacked-track" aria-label={`${taken} taken, ${missed} missed, ${snoozed} snoozed`}>
      <span className="an-segment-taken" style={{ width: `${(taken / total) * 100}%` }} />
      <span className="an-segment-missed" style={{ width: `${(missed / total) * 100}%` }} />
      <span className="an-segment-snoozed" style={{ width: `${(snoozed / total) * 100}%` }} />
    </div>
  )
}

function EmptyState({ children }) {
  return (
    <div className="an-empty">
      <span><BarChart3 size={23} /></span>
      <p>{children}</p>
    </div>
  )
}

export default function AnalyticsPage({ caregiverMode = false, patients = [], selectedPatientProfileId = null, onPatientChange }) {
  const [days, setDays] = useState(30)
  const [period, setPeriod] = useState('daily')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    async function loadAnalytics() {
      setLoading(true)
      setError('')

      if (caregiverMode && !selectedPatientProfileId) {
        setData(null)
        setLoading(false)
        return
      }

      setData(null)

      try {
        const endpoint = caregiverMode
          ? `/api/caregiver/analytics/${selectedPatientProfileId}`
          : '/api/analytics/'

        const response = await api.get(endpoint, {
          params: { days, period },
        })

        if (active) setData(response.data)
      } catch (requestError) {
        if (active) {
          setError(
            requestError?.response?.data?.detail ||
            'Analytics could not be loaded. Please check your connection and try again.'
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadAnalytics()

    return () => {
      active = false
    }
  }, [days, period, reloadKey, caregiverMode, selectedPatientProfileId])

  const kpis = data?.kpis || {}
  const breakdown = data?.status_breakdown || {}

  const statusItems = [
    { label: 'Taken', value: Number(breakdown.taken) || 0, tone: 'taken', color: '#239b69' },
    { label: 'Missed', value: Number(breakdown.missed) || 0, tone: 'missed', color: '#df6965' },
    { label: 'Pending', value: Number(breakdown.pending) || 0, tone: 'pending', color: '#e4a642' },
    { label: 'Snoozed', value: Number(breakdown.snoozed) || 0, tone: 'snoozed', color: '#8973c8' },
  ]

  const statusTotal = statusItems.reduce((sum, item) => sum + item.value, 0)
  const STATUS_RADIUS = 48
  const STATUS_CIRCUMFERENCE = 2 * Math.PI * STATUS_RADIUS
  let statusOffset = 0

  const statusSegments = statusItems.map(item => {
    const dashLength = statusTotal > 0
      ? (item.value / statusTotal) * STATUS_CIRCUMFERENCE
      : 0

    const segment = {
      ...item,
      dashLength,
      dashOffset: statusOffset,
      percentage: statusTotal > 0 ? (item.value / statusTotal) * 100 : 0,
    }

    statusOffset += dashLength
    return segment
  })

  return (
    <div className="an-page">
      <header className="an-header">
        <div>
          <span className="an-eyebrow"><Sparkles size={14} /> {caregiverMode ? "PATIENT HEALTH INSIGHTS" : "YOUR HEALTH INSIGHTS"}</span>
          <h1>{caregiverMode ? "Patient analytics" : "Medication analytics"}</h1>
          <p>{caregiverMode ? "Review medication adherence and progress for your assigned patient." : "Understand your routine, track consistency, and see your progress over time."}</p>
        </div>

        <button
          type="button"
          className="an-refresh"
          onClick={() => setReloadKey(value => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? 'an-spin' : ''} />
          Refresh
        </button>
      </header>

      <section className="an-controls">
        {caregiverMode && (
          <div className="an-period-select">
            <label htmlFor="an-patient">Patient</label>
            <select
              id="an-patient"
              value={selectedPatientProfileId || ''}
              onChange={(event) => onPatientChange?.(
                event.target.value ? Number(event.target.value) : null
              )}
            >
              <option value="">Select patient</option>
              {patients.filter(patient => patient.profile_id).map(patient => (
                <option key={patient.profile_id} value={patient.profile_id}>
                  {patient.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="an-control-copy">
          <CalendarDays size={17} />
          <span>Reporting period</span>
        </div>

        <div className="an-control-buttons">
          {[7, 30, 90, 365].map(value => (
            <button
              key={value}
              type="button"
              className={days === value ? 'an-selected' : ''}
              onClick={() => setDays(value)}
            >
              {value === 365 ? '1 year' : `${value} days`}
            </button>
          ))}
        </div>

        <div className="an-period-select">
          <label htmlFor="an-period">Trend view</label>
          <select id="an-period" value={period} onChange={event => setPeriod(event.target.value)}>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
      </section>

      {error && (
        <div className="an-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" onClick={() => setReloadKey(value => value + 1)}>Try again</button>
        </div>
      )}

      {caregiverMode && !selectedPatientProfileId ? (
        <div className="an-loading">Select an assigned patient to view their analytics.</div>
      ) : loading && !data ? (
        <div className="an-loading"><RefreshCw size={21} className="an-spin" /> Loading your analytics...</div>
      ) : (
        <>
          <section className="an-kpi-grid">
            <KpiCard
              icon={Target}
              label="Medication adherence"
              value={formatPercent(kpis.adherence_rate)}
              note={`${kpis.completed_doses || 0} completed dose outcomes`}
              tone="green"
            />
            <KpiCard
              icon={CheckCircle2}
              label="Doses taken"
              value={kpis.total_taken || 0}
              note="Successfully recorded"
              tone="blue"
            />
            <KpiCard
              icon={AlertCircle}
              label="Doses missed"
              value={kpis.total_missed || 0}
              note="Require attention"
              tone="orange"
            />
            <KpiCard
              icon={Clock3}
              label="On-time rate"
              value={formatPercent(kpis.on_time_rate)}
              note={Number(kpis.on_time_rate) === 0 ? "No doses recorded within 30 minutes" : "Taken within 30 minutes of schedule"}
              tone="violet"
            />
          </section>

          <section className="an-main-grid">
            <article className="an-panel an-trend-panel">
              <div className="an-panel-heading">
                <div>
                  <span className="an-panel-kicker">YOUR CONSISTENCY</span>
                  <h2>Adherence trend</h2>
                  <p>Percentage of taken doses among completed outcomes.</p>
                </div>
                <span className="an-panel-icon"><TrendingUp size={20} /></span>
              </div>
              <TrendChart data={data?.trend || []} />
              <div className="an-chart-legend">
                <span><i className="an-legend-line" /> Adherence</span>
                <span>Pending doses are excluded</span>
              </div>
            </article>

            <article className="an-panel an-status-panel">
              <div className="an-panel-heading">
                <div>
                  <span className="an-panel-kicker">DOSE OVERVIEW</span>
                  <h2>Dose breakdown</h2>
                  <p>All recorded dose statuses.</p>
                </div>
                <span className="an-panel-icon an-icon-purple"><Activity size={20} /></span>
              </div>

              <div className="an-status-visual">
                <div className="an-donut-wrap">
                  {statusTotal > 0 ? (
                    <svg
                      className="an-donut-chart"
                      viewBox="0 0 128 128"
                      role="img"
                      aria-label={`Dose status distribution: ${statusTotal} total records`}
                    >
                      <circle
                        cx="64"
                        cy="64"
                        r={STATUS_RADIUS}
                        fill="none"
                        stroke="#edf1ed"
                        strokeWidth="18"
                      />

                      {statusSegments.filter(item => item.value > 0).map(item => (
                        <circle
                          key={item.label}
                          className="an-donut-segment"
                          cx="64"
                          cy="64"
                          r={STATUS_RADIUS}
                          fill="none"
                          stroke={item.color}
                          strokeWidth="18"
                          strokeDasharray={`${item.dashLength} ${STATUS_CIRCUMFERENCE - item.dashLength}`}
                          strokeDashoffset={-item.dashOffset}
                          transform="rotate(-90 64 64)"
                          tabIndex="0"
                        >
                          <title>{`${item.label}: ${item.value} doses (${item.percentage.toFixed(1)}%)`}</title>
                        </circle>
                      ))}
                      <text x="64" y="60" className="an-donut-total">{statusTotal}</text>
                      <text x="64" y="75" className="an-donut-caption">Total doses</text>
                    </svg>
                  ) : (
                    <div className="an-donut-empty">
                      <strong>0</strong>
                      <span>No dose data</span>
                    </div>
                  )}
                </div>

                <div className="an-breakdown-list">
                  {statusSegments.map(item => (
                    <div className="an-breakdown-row" key={item.label}>
                      <span>
                        <i
                          className="an-status-dot"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.label}
                      </span>
                      <strong>
                        {item.value}
                        <small>{item.percentage.toFixed(1)}%</small>
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </article>
          </section>

          <section className="an-panel an-medication-panel">
            <div className="an-panel-heading">
              <div>
                <span className="an-panel-kicker">MEDICATION PERFORMANCE</span>
                <h2>Consistency by medication</h2>
                <p>Compare recorded outcomes for each medicine.</p>
              </div>
              <span className="an-panel-icon"><Pill size={20} /></span>
            </div>

            {!data?.medication_breakdown?.length ? (
              <EmptyState>No medication dose records found for this period.</EmptyState>
            ) : (
              <div className="an-medication-list">
                {data.medication_breakdown.map(item => (
                  <div className="an-medication-row" key={item.medication_name}>
                    <div className="an-medication-name">
                      <span className="an-medication-symbol"><Pill size={17} /></span>
                      <div>
                        <strong>{item.medication_name}</strong>
                        <small>{item.taken} taken Â· {item.missed} missed Â· {item.snoozed} snoozed</small>
                      </div>
                    </div>
                    <div className="an-medication-progress">
                      <div className="an-progress-track">
                        <span style={{ width: `${item.adherence}%` }} />
                      </div>
                      <strong>{item.eligible ? formatPercent(item.adherence) : 'â€”'}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="an-bottom-grid">
            <article className="an-panel">
              <div className="an-panel-heading">
                <div>
                  <span className="an-panel-kicker">DAILY ROUTINE</span>
                  <h2>Consistency by time</h2>
                  <p>See when your doses are recorded.</p>
                </div>
                <span className="an-panel-icon"><Clock3 size={20} /></span>
              </div>

              <div className="an-time-list">
                {(data?.time_breakdown || []).map(item => (
                  <div className="an-time-row" key={item.period}>
                    <div className="an-time-heading">
                      <strong>{item.period}</strong>
                      <span>{item.eligible ? formatPercent(item.adherence) : 'No completed outcomes'}</span>
                    </div>
                    <BreakdownBar taken={item.taken} missed={item.missed} snoozed={item.snoozed} />
                  </div>
                ))}
              </div>
            </article>

            <article className="an-panel">
              <div className="an-panel-heading">
                <div>
                  <span className="an-panel-kicker">PERSONALIZED SUMMARY</span>
                  <h2>Insights</h2>
                  <p>Observations from your recorded dose history.</p>
                </div>
                <span className="an-panel-icon an-icon-gold"><Sparkles size={20} /></span>
              </div>

              <div className="an-insight-list">
                {(data?.insights || []).map((item, index) => (
                  <div className={`an-insight an-insight-${item.type}`} key={`${item.title}-${index}`}>
                    <span>{item.type === 'positive' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}</span>
                    <div><strong>{item.title}</strong><p>{item.message}</p></div>
                  </div>
                ))}
              </div>
            </article>
          </section>

          <footer className="an-footnote">
            <BarChart3 size={16} />
            <span>
              Analytics are calculated from your recorded medication history for {days} days.
              Adherence excludes pending and snoozed doses. On-time means recorded within 30 minutes
              after the scheduled time. These insights are informational, not medical advice.
            </span>
          </footer>
        </>
      )}
    </div>
  )
}
