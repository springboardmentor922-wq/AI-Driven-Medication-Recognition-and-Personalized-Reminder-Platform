import { useEffect, useState } from 'react'
import { Activity, CalendarDays, CheckCircle2, Clock3, Pill, TrendingUp } from 'lucide-react'
import {
  getMyMedicationAnalytics,
  getMyMedicines,
  getMyRefillPredictions,
} from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { MetricCard, PageHeading, Panel } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import { formatDosageAnalysis } from '../dosageAnalysisDisplay.js'
import './medication-history.css'
import './adherence-reports.css'

function localDateValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function AdherenceTrendChart({ trend, onSelect }) {
  const width = 820
  const height = 220
  const inset = 30
  const usableWidth = width - inset * 2
  const usableHeight = height - inset * 2
  const points = trend.map((point, index) => ({
    ...point,
    x: inset + (trend.length <= 1 ? usableWidth / 2 : index * usableWidth / (trend.length - 1)),
    y: point.adherence_percentage == null ? null : height - inset - (point.adherence_percentage / 100) * usableHeight,
  })).filter((point) => point.y !== null)
  const polyline = points.map((point) => `${point.x},${point.y}`).join(' ')
  return (
    <figure className="adherence-trend-figure adherence-interactive-chart">
      {points.length === 0 ? <p className="history-message">No eligible doses to plot for this period.</p> : (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Interactive medication adherence trend">
          {[0, 50, 100].map((value) => {
            const y = height - inset - (value / 100) * usableHeight
            return <g key={value}><line x1={inset} x2={width - inset} y1={y} y2={y} /><text x="2" y={y + 4}>{value}%</text></g>
          })}
          {points.length > 1 && <polyline points={polyline} />}
          {points.map((point) => <circle
            key={point.date}
            cx={point.x}
            cy={point.y}
            r="5"
            role="button"
            tabIndex={0}
            aria-label={`${point.date}: ${point.adherence_percentage}% adherence, ${point.taken_doses} taken of ${point.total_scheduled_doses} eligible doses. View details.`}
            onClick={() => onSelect(point)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelect(point)
              }
            }}
          ><title>{point.date}: {point.adherence_percentage}% ({point.taken_doses}/{point.total_scheduled_doses})</title></circle>)}
          {trend.map((point, index) => index % Math.max(1, Math.ceil(trend.length / 7)) === 0 || index === trend.length - 1
            ? <text className="adherence-trend-date" key={point.date} x={inset + (trend.length <= 1 ? usableWidth / 2 : index * usableWidth / (trend.length - 1))} y={height - 4} textAnchor="middle">{point.date.slice(5)}</text>
            : null)}
        </svg>
      )}
      <figcaption>Confirmed taken doses ÷ eligible scheduled doses. Future doses are excluded; missed, pending, and postponed eligible doses remain in the denominator. Select a point for its counts.</figcaption>
    </figure>
  )
}

function MissedPattern({ title, rows }) {
  const max = Math.max(1, ...rows.map((row) => row.count))
  return <div className="report-pattern"><h4>{title}</h4>{rows.map((row) => <div className="report-pattern-row" key={row.label}><span>{row.label}</span><span className="report-pattern-track"><span style={{ width: `${row.count * 100 / max}%` }} /></span><strong>{row.count}</strong></div>)}</div>
}

function AdherenceReportsPage() {
  const { token } = useAuth()
  const [timeRange, setTimeRange] = useState('daily')
  const [medicineId, setMedicineId] = useState('')
  const [startDate, setStartDate] = useState(() => localDateValue())
  const [endDate, setEndDate] = useState(() => localDateValue())
  const [analytics, setAnalytics] = useState(null)
  const [medicines, setMedicines] = useState([])
  const [dosageRows, setDosageRows] = useState([])
  const [selectedPoint, setSelectedPoint] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const invalidDates = timeRange === 'custom' && (!startDate || !endDate || startDate > endDate)

  useEffect(() => {
    let active = true
    Promise.all([getMyMedicines(token), getMyRefillPredictions(token)])
      .then(([medicineRecords, predictions]) => {
        if (active) { setMedicines(medicineRecords); setDosageRows(predictions) }
      })
      .catch((requestError) => { if (active) setError(requestError.message || 'Unable to load medication and dosage details.') })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    let active = true
    if (invalidDates) { setIsLoading(false); return () => { active = false } }
    setIsLoading(true)
    setError('')
    setSelectedPoint(null)
    const filters = {
      time_range: timeRange,
      ...(medicineId ? { medicine_id: Number(medicineId) } : {}),
      ...(timeRange === 'custom' ? { start_date: startDate, end_date: endDate } : {}),
    }
    getMyMedicationAnalytics(token, filters)
      .then((result) => { if (active) setAnalytics(result) })
      .catch((requestError) => { if (active) { setAnalytics(null); setError(requestError.message || 'Unable to load adherence reports.') } })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [token, timeRange, medicineId, startDate, endDate, invalidDates])

  const summary = analytics?.summary
  const countsUnavailable = isLoading || Boolean(error) || invalidDates

  return (
    <DashboardLayout role="patient">
      <PageHeading eyebrow="Medication insights" title="Adherence reports" description="Explore confirmed intake, missed-dose patterns, and saved dosage schedules over time." />
      {error && <Notice variant="error">{error}</Notice>}
      <Panel title="Report filters" subtitle="Choose the period and, optionally, one medicine.">
        <div className="history-filters report-filters">
          <label>Period<select value={timeRange} onChange={(event) => setTimeRange(event.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="custom">Custom dates</option></select></label>
          <label>Medicine<select value={medicineId} onChange={(event) => setMedicineId(event.target.value)}><option value="">All medicines</option>{medicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.medicine_name}</option>)}</select></label>
          {timeRange === 'custom' && <div className="history-date-filters"><label>Start date<input type="date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} /></label><label>End date<input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} /></label></div>}
        </div>
        {invalidDates && <Notice variant="error">Choose a valid range. The end date must be on or after the start date.</Notice>}
      </Panel>

      <div className="history-summary-grid history-analytics-summary-grid">
        <MetricCard label="Adherence" value={countsUnavailable ? '—' : summary?.adherence_percentage == null ? '—' : `${summary.adherence_percentage}%`} detail="Confirmed taken / eligible doses" icon={Activity} tone="blue" />
        <MetricCard label="Scheduled" value={countsUnavailable ? '—' : summary?.total_scheduled_doses ?? 0} detail="Elapsed schedule occurrences" icon={CalendarDays} tone="purple" />
        <MetricCard label="Taken" value={countsUnavailable ? '—' : summary?.taken_doses ?? 0} detail="Confirmed taken" icon={CheckCircle2} tone="green" />
        <MetricCard label="Missed" value={countsUnavailable ? '—' : summary?.missed_doses ?? 0} detail="Marked missed" icon={TrendingUp} tone="orange" />
        <MetricCard label="Snoozed" value={countsUnavailable ? '—' : summary?.postponed_doses ?? 0} detail="Awaiting a final response" icon={Clock3} tone="blue" />
      </div>

      <Panel title="Medication usage trend" subtitle="Daily adherence for the selected reporting period.">
        {isLoading ? <p className="history-message" role="status">Loading your report…</p> : analytics && <>
          <p className="adherence-definition-note">{analytics.adherence_definition}</p>
          <AdherenceTrendChart trend={analytics.trend} onSelect={setSelectedPoint} />
          {selectedPoint && <div className="report-point-detail"><strong>{new Date(`${selectedPoint.date}T00:00:00`).toLocaleDateString(undefined, { dateStyle: 'full' })}</strong><span>{selectedPoint.adherence_percentage == null ? 'No eligible doses' : `${selectedPoint.adherence_percentage}% adherence`}</span><span>{selectedPoint.taken_doses} taken · {selectedPoint.missed_doses} missed · {selectedPoint.postponed_doses} snoozed · {selectedPoint.total_scheduled_doses} eligible</span></div>}
          <p className="report-postponed-note">Snoozed doses awaiting a final response count as eligible, not taken. Snoozes that later become taken count as taken; postponement events are shown separately ({summary?.postponed_events ?? 0} in this period).</p>
        </>}
      </Panel>

      <div className="report-detail-grid">
        <Panel title="Medicine-wise adherence" subtitle="Review the recorded outcome counts for each medicine.">
          {isLoading ? <p className="history-message">Loading medicine details…</p> : !analytics?.medicine_analysis.length ? <p className="history-message">No eligible doses are recorded for this selection.</p> : <div className="history-table-wrap"><table className="history-table adherence-medicine-table"><thead><tr><th>Medicine</th><th>Taken</th><th>Missed</th><th>Snoozed</th><th>Eligible</th><th>Adherence</th></tr></thead><tbody>{analytics.medicine_analysis.map((item) => <tr key={item.medicine_id}><td><strong>{item.medicine_name}</strong></td><td>{item.taken_doses}</td><td>{item.missed_doses}</td><td>{item.postponed_doses}</td><td>{item.total_scheduled_doses}</td><td>{item.adherence_percentage == null ? '—' : `${item.adherence_percentage}%`}</td></tr>)}</tbody></table></div>}
        </Panel>
        <Panel title="Missed-dose patterns" subtitle="Patterns from doses explicitly marked missed.">
          {analytics && <div className="report-patterns"><MissedPattern title="By weekday" rows={analytics.missed_by_weekday} /><MissedPattern title="By time of day" rows={analytics.missed_by_time_of_day} /></div>}
        </Panel>
      </div>

      <Panel title="Dosage analysis" subtitle="Read-only review of prescribed schedule details, expected use, and stock comparability.">
        {isLoading ? <p className="history-message">Loading dosage analysis…</p> : !dosageRows.length ? <div className="report-empty"><Pill size={24} /><p>No saved medicines are available for dosage analysis.</p></div> : <div className="report-dosage-list">{dosageRows.filter((row) => !medicineId || row.medicine_id === Number(medicineId)).map((row) => {
          const analysis = formatDosageAnalysis(row)
          return <article className="report-dosage-card" key={row.medicine_id}><header><div><strong>{row.medicine_name}</strong><span>Saved medicine dosage: {analysis.prescribedDosage}</span></div><span>Expected daily use: {analysis.expectedDailyUse}</span></header>{analysis.schedules.length === 0 ? <p className="patient-dosage-analysis-warning">No schedule is recorded; expected daily use cannot be calculated.</p> : <ul className="patient-dosage-schedule-list">{analysis.schedules.map((schedule) => <li key={schedule.schedule_id}><strong>{schedule.prescribed_quantity}</strong><span>{schedule.frequency_label}</span><span>{schedule.timing_label}</span><span>{schedule.daily_use_label}</span></li>)}</ul>}<p className="patient-dosage-stock-comparison">Stock comparison: {analysis.stockComparison}</p>{analysis.reviewWarnings.map((warning) => <p className="patient-dosage-analysis-warning" key={warning}>{warning}</p>)}</article>
        })}</div>}
        <p className="patient-dosage-analysis-note">This is a consistency review of saved details, not a dosage recommendation. Confirm any schedule correction before saving.</p>
      </Panel>
    </DashboardLayout>
  )
}

export default AdherenceReportsPage
