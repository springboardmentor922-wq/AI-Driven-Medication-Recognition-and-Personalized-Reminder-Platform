import { useCallback, useEffect, useState } from 'react'
import {
  Activity, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft,
  ChevronRight, Clock3, FileClock, Filter, LoaderCircle, Pill,
  RefreshCw, ShieldAlert, Sparkles, X
} from 'lucide-react'
import api from '../services/api'
import './HistoryCenter.css'

const PAGE_SIZE = 10

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'taken', label: 'Taken' },
  { value: 'missed', label: 'Missed' },
  { value: 'pending', label: 'Pending' },
  { value: 'snoozed', label: 'Snoozed' },
]

const PERIOD_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
]


function formatDateTime(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(new Date(value))
}

function statusLabel(status) {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown'
}

function StatusPill({ status }) {
  return <span className={`history-status status-${status}`}>{statusLabel(status)}</span>
}

function SummaryCard({ label, value, icon: Icon, tone, note }) {
  return (
    <article className="history-summary-card">
      <div className={`history-summary-icon ${tone}`}><Icon size={19} /></div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  )
}

export default function HistoryCenter() {
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [summary, setSummary] = useState(null)
  const [status, setStatus] = useState('')
  const [medicationId, setMedicationId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [period, setPeriod] = useState('daily')
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = { limit: PAGE_SIZE, offset: page * PAGE_SIZE }
      if (status) params.status = status
      if (medicationId) params.medication_id = Number(medicationId)
      if (startDate) params.start_date = startDate
      if (endDate) params.end_date = endDate

      const response = await api.get('/api/history/', { params })
      setItems(response.data.items || [])
      setTotal(response.data.total || 0)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load medication history. Please try again.')
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [page, status, medicationId, startDate, endDate])

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true)
    try {
      const params = { period }
      if (startDate) params.start_date = startDate
      if (endDate) params.end_date = endDate
      if (medicationId) params.medication_id = Number(medicationId)

      const response = await api.get('/api/history/reports/summary', { params })
      setSummary(response.data)
    } catch {
      setSummary(null)
    } finally {
      setSummaryLoading(false)
    }
  }, [period, startDate, endDate, medicationId])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadHistory()
    })
    return () => { active = false }
  }, [loadHistory])
  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadSummary()
    })
    return () => { active = false }
  }, [loadSummary])

  async function openDetails(item) {
    setSelected(null)
    setDetailLoading(true)
    try {
      const response = await api.get(`/api/history/${item.id}`)
      setSelected(response.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load dose details.')
    } finally {
      setDetailLoading(false)
    }
  }

  function resetFilters() {
    setStatus('')
    setMedicationId('')
    setStartDate('')
    setEndDate('')
    setPage(0)
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasFilters = status || medicationId || startDate || endDate

  return (
    <div className="history-page">
      <header className="history-heading">
        <div>
          <span className="history-eyebrow"><Sparkles size={14} /> YOUR MEDICATION JOURNEY</span>
          <h1>Medication history</h1>
          <p>Review your doses, track your routine and understand your progress.</p>
        </div>
        <button className="history-refresh" onClick={() => { loadHistory(); loadSummary() }} type="button">
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      <section className="history-summary-section">
        <div className="history-section-title">
          <div><h2>Your dose overview</h2><p>A summary of recorded medication doses.</p></div>
          <label className="history-period-select">
            <CalendarDays size={15} />
            <select value={period} onChange={e => setPeriod(e.target.value)}>
              {PERIOD_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
        </div>

        <div className="history-summary-grid">
          <SummaryCard label="Total doses" value={summaryLoading ? '…' : summary?.total ?? '—'} icon={Activity} tone="mint" note="In selected date range" />
          <SummaryCard label="Taken" value={summaryLoading ? '…' : summary?.taken ?? '—'} icon={CheckCircle2} tone="green" note="Successfully completed" />
          <SummaryCard label="Missed" value={summaryLoading ? '…' : summary?.missed ?? '—'} icon={ShieldAlert} tone="peach" note="Doses marked missed" />
          <SummaryCard label="Pending / snoozed" value={summaryLoading ? '…' : `${summary?.pending ?? 0} / ${summary?.snoozed ?? 0}`} icon={Clock3} tone="blue" note="Awaiting action or snoozed" />
        </div>
      </section>

      <section className="history-panel">
        <div className="history-section-title history-list-heading">
          <div><h2>Dose records</h2><p>{total} record{total === 1 ? '' : 's'} found</p></div>
          <span className="history-record-count"><FileClock size={15} /> Medication log</span>
        </div>

        <div className="history-filters">
          <label className="history-filter-control">
            <Filter size={15} />
            <select value={status} onChange={e => { setStatus(e.target.value); setPage(0) }}>
              {STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="history-filter-control history-date-filter">
            <CalendarDays size={15} />
            <input aria-label="Start date" type="date" value={startDate} onChange={e => { setStartDate(e.target.value); setPage(0) }} />
          </label>
          <label className="history-filter-control history-date-filter">
            <CalendarDays size={15} />
            <input aria-label="End date" type="date" value={endDate} min={startDate || undefined} onChange={e => { setEndDate(e.target.value); setPage(0) }} />
          </label>
          {hasFilters && <button className="history-clear" type="button" onClick={resetFilters}><X size={14} /> Clear filters</button>}
        </div>

        {error && <div className="history-error"><ShieldAlert size={17} />{error}</div>}

        {loading ? (
          <div className="history-loading"><LoaderCircle className="history-spin" size={25} /><span>Loading your dose records…</span></div>
        ) : items.length === 0 ? (
          <div className="history-empty">
            <span><Pill size={27} /></span>
            <h3>No dose records found</h3>
            <p>{hasFilters ? 'Try changing your filters or date range.' : 'Your medication dose history will appear here as reminders are generated and updated.'}</p>
            {hasFilters && <button type="button" onClick={resetFilters}>Clear filters</button>}
          </div>
        ) : (
          <>
            <div className="history-table-wrap">
              <table className="history-table">
                <thead><tr><th>Medicine</th><th>Scheduled dose</th><th>Dosage</th><th>Status</th><th>Action time</th><th></th></tr></thead>
                <tbody>
                  {items.map(item => (
                    <tr key={item.id}>
                      <td><div className="history-medicine"><span><Pill size={16} /></span><strong>{item.medication_name}</strong></div></td>
                      <td>{formatDateTime(item.scheduled_for)}</td>
                      <td>{item.dosage || '—'}</td>
                      <td><StatusPill status={item.status} /></td>
                      <td>{formatDateTime(item.actual_action_at)}</td>
                      <td><button className="history-view-button" type="button" onClick={() => openDetails(item)}>Details <ChevronRight size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="history-pagination">
              <span>Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}</span>
              <div>
                <button type="button" disabled={page === 0} onClick={() => setPage(value => Math.max(0, value - 1))}><ChevronLeft size={16} /> Previous</button>
                <span>Page {page + 1} of {pageCount}</span>
                <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(value => value + 1)}>Next <ChevronRight size={16} /></button>
              </div>
            </div>
          </>
        )}
      </section>

      {detailLoading && <div className="history-modal-backdrop"><div className="history-modal-loading"><LoaderCircle className="history-spin" /> Loading dose details…</div></div>}

      {selected && (
        <div className="history-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null) }}>
          <section className="history-detail-modal" role="dialog" aria-modal="true" aria-label="Dose details">
            <div className="history-modal-heading">
              <div><span className="history-eyebrow">DOSE RECORD</span><h2>{selected.medication_name}</h2></div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close details"><X size={19} /></button>
            </div>
            <div className="history-detail-grid">
              <div><small>Dosage</small><strong>{selected.dosage || 'Not specified'}</strong></div>
              <div><small>Status</small><StatusPill status={selected.status} /></div>
              <div><small>Scheduled for</small><strong>{formatDateTime(selected.scheduled_for)}</strong></div>
              <div><small>Action recorded</small><strong>{formatDateTime(selected.actual_action_at)}</strong></div>
              <div><small>Snooze count</small><strong>{selected.snooze_count}</strong></div>
              <div><small>Next snooze time</small><strong>{formatDateTime(selected.snooze_until)}</strong></div>
            </div>
            <h3 className="history-timeline-title">Dose activity timeline</h3>
            {selected.events?.length ? (
              <div className="history-timeline">
                {selected.events.map(event => (
                  <div className="history-timeline-item" key={event.id}>
                    <span className={`history-event-dot event-${event.event_type}`} />
                    <div><strong>{event.event_type.charAt(0).toUpperCase() + event.event_type.slice(1)}</strong><small>{formatDateTime(event.occurred_at)}</small>
                      {event.snooze_minutes && <p>Snoozed for {event.snooze_minutes} minutes</p>}
                    </div>
                  </div>
                ))}
              </div>
            ) : <p className="history-no-events">No activity events recorded for this dose.</p>}
            <button className="history-modal-close" type="button" onClick={() => setSelected(null)}>Close</button>
          </section>
        </div>
      )}
    </div>
  )
}
