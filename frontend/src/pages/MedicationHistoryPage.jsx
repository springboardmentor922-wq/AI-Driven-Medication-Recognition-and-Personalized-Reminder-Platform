import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import { getMyMedicationHistory, getMyMedicines } from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { PageHeading, Panel } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import './medication-history.css'

function localDateValue() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function MedicationHistoryPage() {
  const { token } = useAuth()
  const [timeRange, setTimeRange] = useState('daily')
  const [status, setStatus] = useState('all')
  const [medicineId, setMedicineId] = useState('')
  const [startDate, setStartDate] = useState(localDateValue)
  const [endDate, setEndDate] = useState(localDateValue)
  const [medicines, setMedicines] = useState([])
  const [history, setHistory] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const invalidDates = timeRange === 'custom' && (!startDate || !endDate || startDate > endDate)

  useEffect(() => {
    let active = true
    getMyMedicines(token)
      .then((rows) => { if (active) setMedicines(rows) })
      .catch((requestError) => { if (active) setError(requestError.message || 'Unable to load your medicine list.') })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    let active = true
    if (invalidDates) { setIsLoading(false); return () => { active = false } }
    setIsLoading(true)
    setError('')
    const filters = {
      time_range: timeRange,
      status,
      ...(medicineId ? { medicine_id: Number(medicineId) } : {}),
      ...(timeRange === 'custom' ? { start_date: startDate, end_date: endDate } : {}),
    }
    getMyMedicationHistory(token, filters)
      .then((result) => { if (active) setHistory(result) })
      .catch((requestError) => { if (active) { setHistory(null); setError(requestError.message || 'Unable to load medication history.') } })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [token, timeRange, status, medicineId, startDate, endDate, invalidDates])

  return (
    <DashboardLayout role="patient">
      <PageHeading eyebrow="Your medication" title="Medication history" description="Review recorded taken, missed, pending, and postponed dose events." />
      <Panel title="Filter history" subtitle="Narrow recorded dose events by period, status, or medicine.">
        <div className="history-filters">
          <label>Period<select value={timeRange} onChange={(event) => setTimeRange(event.target.value)}><option value="daily">Today</option><option value="weekly">This week</option><option value="monthly">This month</option><option value="custom">Custom dates</option></select></label>
          <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="taken">Taken</option><option value="missed">Missed</option><option value="pending">Pending</option><option value="postponed">Postponed</option></select></label>
          <label>Medicine<select value={medicineId} onChange={(event) => setMedicineId(event.target.value)}><option value="">All medicines</option>{medicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.medicine_name}</option>)}</select></label>
          {timeRange === 'custom' && <div className="history-date-filters"><label>Start date<input type="date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} /></label><label>End date<input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} /></label></div>}
        </div>
        {invalidDates && <Notice variant="error">Choose a valid date range. The end date must be on or after the start date.</Notice>}
        {error && <Notice variant="error">{error}</Notice>}
      </Panel>
      <Panel title="Recorded doses" subtitle="Only saved intake history is shown here.">
        {isLoading ? <p className="history-message" role="status">Loading your medication history…</p> : error || invalidDates ? null : !history?.items.length ? <div className="report-empty"><History size={24} /><p>No dose history matches these filters.</p></div> : (
          <div className="history-table-wrap"><table className="history-table"><thead><tr><th>Medicine</th><th>Scheduled</th><th>Status</th><th>Response recorded</th></tr></thead><tbody>{history.items.map((entry) => <tr key={entry.id}><td><strong>{entry.medicine_name}</strong><span>{entry.dosage_snapshot}</span></td><td>{formatDateTime(entry.scheduled_at)}</td><td><span className={`history-status history-status-${entry.postponed ? 'postponed' : entry.status}`}>{entry.postponed ? 'postponed' : entry.status}</span></td><td>{formatDateTime(entry.action_at)}</td></tr>)}</tbody></table></div>
        )}
      </Panel>
    </DashboardLayout>
  )
}

export default MedicationHistoryPage
