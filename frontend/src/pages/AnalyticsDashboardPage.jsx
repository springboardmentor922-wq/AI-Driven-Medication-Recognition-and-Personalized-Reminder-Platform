import { useEffect, useState } from 'react'
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ClipboardList,
  PackageCheck,
  Pill,
  RefreshCw,
  TrendingDown,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  buildAdherenceHeatmap,
  buildAnalyticsOverview,
  filterRefillHistory,
  refillHistoryCategory,
} from '../analyticsDashboard.js'
import { useAuth } from '../auth/useAuth.js'
import {
  getMyMedicationAnalytics,
  getMyMedicines,
  getMyRefillReminders,
  getMyRefillPredictions,
} from '../api/client.js'
import { MetricCard, PageHeading, Panel } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import { refillStatusLabel } from '../refillDisplay.js'
import './analytics-dashboard.css'

function localDateValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function DoseOutcomeChart({ trend, onSelect }) {
  const width = 860
  const height = 250
  const left = 38
  const right = 14
  const top = 14
  const bottom = 38
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const maximum = Math.max(1, ...trend.map((point) => point.total_scheduled_doses))
  const slotWidth = trend.length ? plotWidth / trend.length : plotWidth
  const barWidth = Math.min(20, Math.max(4, slotWidth * 0.62))
  const labelStep = Math.max(1, Math.ceil(trend.length / 8))

  function selectPoint(event, point) {
    if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return
    if (event.type === 'keydown') event.preventDefault()
    onSelect(point)
  }

  if (!trend.length || trend.every((point) => point.total_scheduled_doses === 0)) {
    return <p className="analytics-empty-chart">No scheduled doses have elapsed in this period yet.</p>
  }

  return (
    <div className="analytics-chart-wrap">
      <div className="analytics-chart-legend" aria-label="Chart legend">
        <span><i className="analytics-legend-taken" />Taken</span>
        <span><i className="analytics-legend-missed" />Missed</span>
        <span><i className="analytics-legend-snoozed" />Snoozed</span>
        <span><i className="analytics-legend-pending" />Pending</span>
      </div>
      <svg className="analytics-dose-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily scheduled dose outcomes">
        {[0, 0.5, 1].map((fraction) => {
          const y = top + plotHeight * (1 - fraction)
          return <g key={fraction}><line x1={left} x2={width - right} y1={y} y2={y} /><text x={left - 8} y={y + 4} textAnchor="end">{Math.round(maximum * fraction)}</text></g>
        })}
        {trend.map((point, index) => {
          const center = left + slotWidth * (index + 0.5)
          const takenHeight = point.taken_doses / maximum * plotHeight
          const missedHeight = point.missed_doses / maximum * plotHeight
          const pendingCount = point.pending_doses
          const snoozedCount = point.postponed_doses
          const pendingHeight = pendingCount / maximum * plotHeight
          const snoozedHeight = snoozedCount / maximum * plotHeight
          const totalHeight = takenHeight + missedHeight + snoozedHeight + pendingHeight
          const x = center - barWidth / 2
          const baseline = top + plotHeight
          return <g
            key={point.date}
            className="analytics-dose-column"
            role="button"
            tabIndex={0}
            aria-label={`${point.date}: ${point.taken_doses} taken, ${point.missed_doses} missed, ${snoozedCount} snoozed, ${pendingCount} pending. View details.`}
            onClick={(event) => selectPoint(event, point)}
            onKeyDown={(event) => selectPoint(event, point)}
          >
            <rect className="analytics-column-hit-area" x={center - slotWidth / 2} y={top} width={slotWidth} height={plotHeight + 8} />
            {takenHeight > 0 && <rect className="analytics-bar-taken" x={x} y={baseline - takenHeight} width={barWidth} height={takenHeight} rx="3" />}
            {missedHeight > 0 && <rect className="analytics-bar-missed" x={x} y={baseline - takenHeight - missedHeight} width={barWidth} height={missedHeight} rx="3" />}
            {snoozedHeight > 0 && <rect className="analytics-bar-snoozed" x={x} y={baseline - takenHeight - missedHeight - snoozedHeight} width={barWidth} height={snoozedHeight} rx="3" />}
            {pendingHeight > 0 && <rect className="analytics-bar-pending" x={x} y={baseline - totalHeight} width={barWidth} height={pendingHeight} rx="3" />}
            {(index % labelStep === 0 || index === trend.length - 1) && <text className="analytics-chart-date" x={center} y={height - 10} textAnchor="middle">{point.date.slice(5)}</text>}
            <title>{`${point.date}: ${point.taken_doses} taken, ${point.missed_doses} missed, ${snoozedCount} snoozed, ${pendingCount} pending`}</title>
          </g>
        })}
      </svg>
      <p className="analytics-chart-help">Select a bar to inspect that day’s outcomes.</p>
    </div>
  )
}

function AdherenceTrendChart({ trend, onSelect }) {
  const width = 860
  const height = 220
  const inset = 32
  const usableWidth = width - inset * 2
  const usableHeight = height - inset * 2
  const points = trend.map((point, index) => ({
    ...point,
    x: inset + (trend.length <= 1 ? usableWidth / 2 : index * usableWidth / (trend.length - 1)),
    y: point.adherence_percentage == null ? null : height - inset - point.adherence_percentage / 100 * usableHeight,
  })).filter((point) => point.y !== null)

  if (!points.length) return <p className="analytics-empty-chart">Adherence will appear after scheduled dose times have passed.</p>

  return (
    <svg className="analytics-adherence-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily medication adherence percentage">
      {[0, 50, 100].map((value) => {
        const y = height - inset - value / 100 * usableHeight
        return <g key={value}><line x1={inset} x2={width - inset} y1={y} y2={y} /><text x="2" y={y + 4}>{value}%</text></g>
      })}
      {points.length > 1 && <polyline points={points.map((point) => `${point.x},${point.y}`).join(' ')} />}
      {points.map((point) => <circle
        key={point.date}
        cx={point.x}
        cy={point.y}
        r="5"
        role="button"
        tabIndex={0}
        aria-label={`${point.date}: ${point.adherence_percentage}% adherence. View details.`}
        onClick={() => onSelect(point)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect(point)
          }
        }}
      ><title>{`${point.date}: ${point.adherence_percentage}% adherence`}</title></circle>)}
    </svg>
  )
}

function AdherenceHeatmap({ trend, onSelect }) {
  const { weeks, cells } = buildAdherenceHeatmap(trend)
  if (!cells.length) return <p className="analytics-empty-chart">No calendar activity is available for this date range.</p>
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return (
    <div className="analytics-heatmap-wrap">
      <div className="analytics-heatmap-weekdays" aria-hidden="true">{weekdays.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="analytics-heatmap-grid" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(28px, 1fr))` }}>
        {cells.map((cell) => {
          const description = cell.adherence_percentage == null
            ? `${cell.date}: no eligible doses`
            : `${cell.date}: ${cell.adherence_percentage}% adherence, ${cell.taken_doses} taken, ${cell.missed_doses} missed, ${cell.postponed_doses} snoozed`
          return <button
            className={`analytics-heatmap-cell analytics-heatmap-${cell.activity}`}
            type="button"
            key={cell.date}
            style={{ gridColumn: cell.week + 1, gridRow: cell.weekday + 1 }}
            aria-label={`${description}. View details.`}
            title={description}
            onClick={() => onSelect(cell)}
          >{Number(cell.date.slice(-2))}</button>
        })}
      </div>
      <div className="analytics-heatmap-legend" aria-label="Heatmap adherence legend"><span>Less</span><i className="analytics-heatmap-none" /><i className="analytics-heatmap-low" /><i className="analytics-heatmap-medium" /><i className="analytics-heatmap-high" /><span>More</span></div>
    </div>
  )
}

function formatQuantity(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'Unavailable'
  return `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ''}`
}

function formatDate(value) {
  if (!value) return 'Not estimated'
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

function AnalyticsDashboardPage() {
  const { token } = useAuth()
  const [period, setPeriod] = useState('weekly')
  const [medicineId, setMedicineId] = useState('')
  const [refillFilter, setRefillFilter] = useState('all')
  const [startDate, setStartDate] = useState(() => localDateValue())
  const [endDate, setEndDate] = useState(() => localDateValue())
  const [loadState, setLoadState] = useState(null)
  const [selectedPoint, setSelectedPoint] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const invalidDates = period === 'custom' && (!startDate || !endDate || startDate > endDate)
  const requestKey = JSON.stringify([token, period, medicineId, startDate, endDate, refreshKey])
  const requestIsCurrent = loadState?.key === requestKey
  const isLoading = !invalidDates && !requestIsCurrent
  const error = requestIsCurrent ? loadState.error : ''
  const dashboardData = requestIsCurrent ? loadState.data : null

  useEffect(() => {
    const refresh = () => setRefreshKey((value) => value + 1)
    window.addEventListener('pillsync:medicines-changed', refresh)
    window.addEventListener('pillsync:schedules-changed', refresh)
    window.addEventListener('pillsync:reminders-changed', refresh)
    window.addEventListener('pillsync:refill-reminders-changed', refresh)
    return () => {
      window.removeEventListener('pillsync:medicines-changed', refresh)
      window.removeEventListener('pillsync:schedules-changed', refresh)
      window.removeEventListener('pillsync:reminders-changed', refresh)
      window.removeEventListener('pillsync:refill-reminders-changed', refresh)
    }
  }, [])

  useEffect(() => {
    let active = true
    if (invalidDates) {
      return () => { active = false }
    }

    const filters = {
      time_range: period,
      ...(medicineId ? { medicine_id: Number(medicineId) } : {}),
      ...(period === 'custom' ? { start_date: startDate, end_date: endDate } : {}),
    }
    Promise.all([
      getMyMedicines(token),
      getMyMedicationAnalytics(token, filters),
      getMyRefillPredictions(token),
      getMyRefillReminders(token, { includeHistory: true, limit: 100 }),
    ]).then(([medicines, report, refillPredictions, refillReminders]) => {
      if (active) setLoadState({
        key: requestKey,
        data: { medicines, report, refillPredictions, refillReminders },
        error: '',
      })
    }).catch((requestError) => {
      if (active) {
        setLoadState({
          key: requestKey,
          data: null,
          error: requestError.message || 'Unable to load your medication analytics.',
        })
      }
    })

    return () => { active = false }
  }, [token, period, medicineId, startDate, endDate, invalidDates, refreshKey, requestKey])

  const overview = dashboardData
    ? buildAnalyticsOverview(dashboardData.medicines, dashboardData.report, dashboardData.refillPredictions)
    : null
  const report = dashboardData?.report
  const predictions = (dashboardData?.refillPredictions || []).filter(
    (prediction) => !medicineId || prediction.medicine_id === Number(medicineId),
  )
  const refillHistory = filterRefillHistory(
    dashboardData?.refillReminders || [],
    refillFilter,
    medicineId,
    localDateValue(),
  )
  const refillCounts = {
    upcoming: filterRefillHistory(dashboardData?.refillReminders || [], 'upcoming', medicineId, localDateValue()).length,
    completed: filterRefillHistory(dashboardData?.refillReminders || [], 'completed', medicineId, localDateValue()).length,
    overdue: filterRefillHistory(dashboardData?.refillReminders || [], 'overdue', medicineId, localDateValue()).length,
  }
  const lowStockPredictions = predictions.filter((prediction) =>
    ['running_low', 'refill_required', 'out_of_stock'].includes(prediction.refill_status),
  )

  return (
    <DashboardLayout role="patient">
      <PageHeading
        eyebrow="Medication insights"
        title="Analytics Dashboard"
        description="See medication use, dose outcomes, adherence, and refill needs from your saved records."
        action={<button className="button button-secondary analytics-refresh" type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={isLoading}><RefreshCw size={16} />Refresh</button>}
      />
      {error && <Notice variant="error">{error}</Notice>}

      <Panel title="Date range" subtitle="Choose a reporting period. Dose outcomes include scheduled times that have already passed.">
        <div className="analytics-filter-row">
          <label>Period<select value={period} onChange={(event) => { setSelectedPoint(null); setPeriod(event.target.value) }}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="custom">Custom dates</option></select></label>
          {period === 'custom' && <>
            <label>Start date<input type="date" value={startDate} max={endDate || undefined} onChange={(event) => { setSelectedPoint(null); setStartDate(event.target.value) }} /></label>
            <label>End date<input type="date" value={endDate} min={startDate || undefined} onChange={(event) => { setSelectedPoint(null); setEndDate(event.target.value) }} /></label>
          </>}
          <label>Medicine<select value={medicineId} onChange={(event) => { setSelectedPoint(null); setMedicineId(event.target.value) }}><option value="">All medicines</option>{(dashboardData?.medicines || []).map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.medicine_name}</option>)}</select></label>
        </div>
        {invalidDates && <Notice variant="error">Choose a valid date range. The end date must be on or after the start date.</Notice>}
      </Panel>

      {isLoading && !invalidDates ? <div className="analytics-loading-grid" role="status" aria-live="polite"><span className="analytics-loading-mark" /><span>Loading medication analytics…</span></div> : !error && !invalidDates && overview && <>
        <section className="analytics-metric-grid" aria-label="Medication statistics">
          <MetricCard label="Total medicines" value={overview.totalMedicines} detail="All saved medicine records" icon={Pill} tone="blue" />
          <MetricCard label="Active medications" value={overview.activeMedications} detail="Currently active medicines" icon={ClipboardList} tone="purple" />
          <MetricCard label="Doses scheduled" value={overview.totalScheduledDoses} detail="Eligible doses in this period" icon={CalendarDays} tone="blue" />
          <MetricCard label="Doses taken" value={overview.dosesTaken} detail="Confirmed taken in this period" icon={CheckCircle2} tone="green" />
          <MetricCard label="Missed doses" value={overview.missedDoses} detail="Marked missed in this period" icon={TrendingDown} tone="orange" />
          <MetricCard label="Snoozed doses" value={overview.snoozedDoses} detail="Still awaiting a final response" icon={Clock3} tone="blue" />
          <MetricCard label="Upcoming refills" value={overview.upcomingRefills} detail={`${overview.outOfStock} out of stock · ${overview.refillRequired} refill soon · ${overview.runningLow} running low`} icon={PackageCheck} tone="purple" />
          <MetricCard label="Medication adherence" value={overview.adherencePercentage == null ? '—' : `${overview.adherencePercentage}%`} detail="Confirmed taken / eligible doses" icon={Activity} tone="green" />
        </section>

        {overview.totalMedicines === 0 && overview.totalScheduledDoses === 0 && <div className="analytics-empty-state"><Pill size={24} /><div><strong>No medication data yet</strong><p>Add a medicine and create its schedule to start building your analytics.</p></div><Link className="button button-secondary" to="/patient/medicines">Add a medicine</Link></div>}

        <Panel title="Dose outcomes" subtitle="Daily taken, missed, and still-pending outcomes for the selected period.">
          <DoseOutcomeChart trend={report?.trend || []} onSelect={setSelectedPoint} />
          {selectedPoint && <div className="analytics-point-detail"><strong>{new Date(`${selectedPoint.date}T00:00:00`).toLocaleDateString(undefined, { dateStyle: 'full' })}</strong><span>{selectedPoint.total_scheduled_doses} eligible doses</span><span>{selectedPoint.taken_doses} taken</span><span>{selectedPoint.missed_doses} missed</span><span>{selectedPoint.postponed_doses} snoozed</span><span>{selectedPoint.pending_doses} pending</span></div>}
        </Panel>

        <div className="analytics-detail-grid">
          <Panel title="Adherence trend" subtitle="Confirmed taken doses as a percentage of eligible doses.">
            <AdherenceTrendChart trend={report?.trend || []} onSelect={setSelectedPoint} />
            <p className="analytics-chart-help">Missed, pending, and snoozed doses remain in the denominator. Future doses are excluded.</p>
          </Panel>
          <Panel title="Medicine breakdown" subtitle="Dose outcomes by medicine in this period. Missed doses are highlighted for review.">
            {!report?.medicine_analysis?.length ? <p className="analytics-empty-chart">No eligible dose outcomes to compare yet.</p> : <div className="analytics-medicine-list">{report.medicine_analysis.map((medicine) => <article className={`analytics-medicine-row${medicine.missed_doses ? ' analytics-medicine-row-missed' : ''}`} key={medicine.medicine_id}><div><Link className="analytics-medicine-link" to="/patient/refills" state={{ medicineId: medicine.medicine_id }}>{medicine.medicine_name}</Link><span>{medicine.taken_doses} taken · {medicine.missed_doses} missed · {medicine.postponed_doses} snoozed · {medicine.total_scheduled_doses} eligible</span></div><strong className="analytics-medicine-rate">{medicine.adherence_percentage == null ? '—' : `${medicine.adherence_percentage}%`}</strong><div className="analytics-medicine-track" aria-label={`${medicine.medicine_name} adherence`}><span style={{ width: `${medicine.adherence_percentage ?? 0}%` }} /></div>{medicine.missed_doses > 0 && <span className="analytics-missed-flag">{medicine.missed_doses} missed dose{medicine.missed_doses === 1 ? '' : 's'} to review</span>}</article>)}</div>}
          </Panel>
        </div>

        <Panel title="Adherence calendar" subtitle="Daily activity from the selected date range. Select a day to review its dose outcomes.">
          <AdherenceHeatmap trend={report?.trend || []} onSelect={setSelectedPoint} />
        </Panel>

        <Panel title="Refill forecasts" subtitle="Stock quantities and depletion dates come from the backend schedule-based refill prediction.">
          {!predictions.length ? <div className="analytics-empty-chart"><p>No medicine refill forecasts are available.</p><Link className="button button-secondary" to="/patient/medicines">Add a medicine</Link></div> : <>
            {lowStockPredictions.length > 0 && <div className="analytics-low-stock-callout"><PackageCheck size={18} /><span><strong>{lowStockPredictions.length} medicine{lowStockPredictions.length === 1 ? '' : 's'} need refill attention.</strong> Running low, refill soon, and out-of-stock items are listed first.</span></div>}
            <div className="analytics-refill-table-wrap"><table className="analytics-refill-table"><thead><tr><th>Medicine</th><th>Remaining stock</th><th>Estimated depletion</th><th>Predicted refill by</th><th>Status</th></tr></thead><tbody>{[...predictions].sort((a, b) => Number(lowStockPredictions.includes(b)) - Number(lowStockPredictions.includes(a)) || a.medicine_name.localeCompare(b.medicine_name)).map((prediction) => <tr key={prediction.medicine_id}>
              <th scope="row"><Link to="/patient/refills" state={{ medicineId: prediction.medicine_id }}>{prediction.medicine_name}</Link></th>
              <td>{formatQuantity(prediction.available_quantity, prediction.quantity_unit)}</td>
              <td>{formatDate(prediction.estimated_depletion_date)}</td>
              <td>{prediction.refill_status === 'out_of_stock' ? 'Refill now' : prediction.estimated_depletion_date ? formatDate(prediction.estimated_depletion_date) : 'No estimate'}</td>
              <td><span className={`analytics-refill-status analytics-refill-status-${prediction.refill_status}`}>{refillStatusLabel(prediction.refill_status)}</span></td>
            </tr>)}</tbody></table></div>
            <p className="analytics-chart-help">The refill-by date uses the predicted depletion date as the latest date to replenish supply. “Unavailable” means current quantities or schedules cannot support a forecast.</p>
          </>}
        </Panel>

        <Panel title="Refill history" subtitle="Review active refill reminders, completed reminders, and reminders past their predicted depletion date.">
          <div className="analytics-refill-history-controls">
            <label>Show<select value={refillFilter} onChange={(event) => setRefillFilter(event.target.value)}><option value="all">All refill events</option><option value="upcoming">Upcoming ({refillCounts.upcoming})</option><option value="completed">Completed ({refillCounts.completed})</option><option value="overdue">Overdue ({refillCounts.overdue})</option></select></label>
            <span>{refillHistory.length} event{refillHistory.length === 1 ? '' : 's'}</span>
          </div>
          {!dashboardData?.refillReminders.length ? <p className="analytics-empty-chart">No refill reminders have been recorded yet. Reminder history appears when the backend refill scheduler creates an event.</p> : !refillHistory.length ? <p className="analytics-empty-chart">No refill events match this filter.</p> : <div className="analytics-refill-table-wrap"><table className="analytics-refill-table analytics-history-table"><thead><tr><th>Medicine</th><th>Quantity at reminder</th><th>Predicted depletion</th><th>Category</th><th>Reminder</th><th>Created</th></tr></thead><tbody>{refillHistory.map((reminder) => {
            const category = refillHistoryCategory(reminder, localDateValue())
            return <tr key={reminder.id}>
              <th scope="row"><Link to="/patient/refills" state={{ medicineId: reminder.medicine_id }}>{reminder.medicine_name}</Link></th>
              <td>{formatQuantity(reminder.available_quantity, reminder.quantity_unit)}</td>
              <td>{formatDate(reminder.estimated_depletion_date)}</td>
              <td><span className={`analytics-refill-status analytics-refill-status-${category}`}>{category === 'completed' ? 'Completed' : category === 'overdue' ? 'Overdue' : 'Upcoming'}</span></td>
              <td>{reminder.status === 'resolved' ? 'Resolved' : reminder.status === 'acknowledged' ? 'Acknowledged' : 'Pending'}</td>
              <td>{new Date(reminder.created_at).toLocaleDateString()}</td>
            </tr>
          })}</tbody></table></div>}
        </Panel>

        <Panel title="Missed dose patterns" subtitle="Counts from doses marked missed, grouped by scheduled weekday and time of day.">
          <div className="analytics-pattern-grid">{[
            { title: 'By weekday', rows: report?.missed_by_weekday || [] },
            { title: 'By time of day', rows: report?.missed_by_time_of_day || [] },
          ].map(({ title, rows }) => {
            const maximum = Math.max(1, ...rows.map((row) => row.count))
            return <section className="analytics-pattern" key={title}><h3>{title}</h3>{rows.map((row) => <div className="analytics-pattern-row" key={row.label}><span>{row.label}</span><span className="analytics-pattern-track"><span style={{ width: `${row.count * 100 / maximum}%` }} /></span><strong>{row.count}</strong></div>)}</section>
          })}</div>
        </Panel>
      </>}
    </DashboardLayout>
  )
}

export default AnalyticsDashboardPage
