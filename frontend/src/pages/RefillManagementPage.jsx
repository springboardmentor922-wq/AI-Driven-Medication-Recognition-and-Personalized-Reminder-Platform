import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  ChevronRight,
  Clock3,
  Package,
  Pill,
  RefreshCw,
  X,
} from 'lucide-react'
import { useAuth } from '../auth/useAuth.js'
import {
  acknowledgeMyRefillReminder,
  getMyMedicines,
  getMyRefillPredictions,
  getMyRefillReminders,
  updateMyMedicine,
} from '../api/client.js'
import { refillStatusLabel } from '../refillDisplay.js'
import { refillDeliveryMessage } from '../refillNotificationDisplay.js'
import { MetricCard, PageHeading, Panel } from '../components/DashboardComponents.jsx'
import Notice from '../components/Notice.jsx'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import './refill-management.css'

const STOCK_UNITS = ['tablet', 'capsule', 'ml', 'mg', 'mcg', 'g', 'iu', 'dose', 'patch', 'puff', 'drop', 'sachet', 'unit']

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

function refillLabel(prediction) {
  return refillStatusLabel(prediction.refill_status)
}

function RefillManagementPage() {
  const { token } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const requestedMedicineIdRef = useRef(location.state?.medicineId ?? null)
  const [predictions, setPredictions] = useState(null)
  const [medicines, setMedicines] = useState([])
  const [reminders, setReminders] = useState(null)
  const [selected, setSelected] = useState(null)
  const [stockQuantity, setStockQuantity] = useState('')
  const [stockUnit, setStockUnit] = useState('')
  const [leadDays, setLeadDays] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingStock, setIsSavingStock] = useState(false)
  const [isSavingLead, setIsSavingLead] = useState(false)
  const [busyReminderId, setBusyReminderId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadRefillData = useCallback(async () => {
    setError('')
    try {
      const [nextPredictions, nextMedicines, nextReminders] = await Promise.all([
        getMyRefillPredictions(token),
        getMyMedicines(token),
        getMyRefillReminders(token),
      ])
      setPredictions(nextPredictions)
      setMedicines(nextMedicines)
      setReminders(nextReminders)
      const requestedMedicineId = requestedMedicineIdRef.current
      if (requestedMedicineId) {
        const prediction = nextPredictions.find((item) => item.medicine_id === Number(requestedMedicineId))
        if (prediction) {
          const medicine = nextMedicines.find((item) => item.id === prediction.medicine_id)
          setSelected(prediction)
          setStockQuantity('')
          setStockUnit(medicine?.quantity_unit || '')
          setLeadDays(medicine?.refill_reminder_lead_days == null ? '' : String(medicine.refill_reminder_lead_days))
          setError('')
          setSuccess('')
        }
        requestedMedicineIdRef.current = null
        navigate('/patient/refills', { replace: true, state: null })
      }
    } catch (requestError) {
      setError(requestError.message || 'Unable to load refill management data.')
    } finally {
      setIsLoading(false)
    }
  }, [token, navigate])

  useEffect(() => {
    void loadRefillData()
    const refresh = () => void loadRefillData()
    window.addEventListener('pillsync:medicines-changed', refresh)
    window.addEventListener('pillsync:schedules-changed', refresh)
    window.addEventListener('pillsync:refill-reminders-changed', refresh)
    return () => {
      window.removeEventListener('pillsync:medicines-changed', refresh)
      window.removeEventListener('pillsync:schedules-changed', refresh)
      window.removeEventListener('pillsync:refill-reminders-changed', refresh)
    }
  }, [loadRefillData])

  const medicineById = useMemo(
    () => new Map(medicines.map((medicine) => [medicine.id, medicine])),
    [medicines],
  )
  const lowStock = (predictions || []).filter((item) =>
    ['running_low', 'refill_required', 'out_of_stock'].includes(item.refill_status),
  )
  const neededCount = (predictions || []).filter((item) => ['refill_required', 'out_of_stock'].includes(item.refill_status)).length
  const upcomingCount = (predictions || []).filter((item) => item.refill_status === 'running_low').length
  const pendingReminders = (reminders || []).filter((item) => item.status === 'pending')

  function openDetails(prediction) {
    const medicine = medicineById.get(prediction.medicine_id)
    setSelected(prediction)
    setStockQuantity('')
    setStockUnit(medicine?.quantity_unit || '')
    setLeadDays(medicine?.refill_reminder_lead_days == null ? '' : String(medicine.refill_reminder_lead_days))
    setError('')
    setSuccess('')
  }

  function closeDetails() {
    if (isSavingStock || isSavingLead) return
    setSelected(null)
    setStockQuantity('')
    setError('')
    setSuccess('')
  }

  async function saveStock(event) {
    event.preventDefault()
    if (!selected) return
    const quantity = Number(stockQuantity)
    if (!Number.isFinite(quantity) || quantity <= 0 || !stockUnit) {
      setError('Enter the current physical stock count and select its unit.')
      return
    }
    setError('')
    setSuccess('')
    setIsSavingStock(true)
    try {
      await updateMyMedicine(token, selected.medicine_id, {
        total_quantity: String(quantity),
        quantity_unit: stockUnit,
      })
      setSuccess('Stock count saved. Refill estimates are being refreshed from your schedules and confirmed intake history.')
      window.dispatchEvent(new Event('pillsync:medicines-changed'))
      await loadRefillData()
      setStockQuantity('')
    } catch (requestError) {
      setError(requestError.message || 'Unable to update medicine stock.')
    } finally {
      setIsSavingStock(false)
    }
  }

  async function saveReminderPreference(event) {
    event.preventDefault()
    if (!selected) return
    setError('')
    setSuccess('')
    setIsSavingLead(true)
    try {
      await updateMyMedicine(token, selected.medicine_id, {
        refill_reminder_lead_days: leadDays === '' ? null : Number(leadDays),
      })
      setSuccess(leadDays === ''
        ? 'Reminder timing now follows the application default.'
        : `Reminder preference saved: notify ${leadDays} days before estimated depletion.`)
      window.dispatchEvent(new Event('pillsync:medicines-changed'))
      await loadRefillData()
    } catch (requestError) {
      setError(requestError.message || 'Unable to save refill reminder timing.')
    } finally {
      setIsSavingLead(false)
    }
  }

  async function acknowledge(reminder) {
    setError('')
    setSuccess('')
    setBusyReminderId(reminder.id)
    try {
      await acknowledgeMyRefillReminder(token, reminder.id)
      setSuccess(`${reminder.medicine_name} refill reminder acknowledged.`)
      window.dispatchEvent(new Event('pillsync:refill-reminders-changed'))
      await loadRefillData()
    } catch (requestError) {
      setError(requestError.message || 'Unable to update this refill reminder.')
    } finally {
      setBusyReminderId(null)
    }
  }

  function focusReminderMedicine(reminder) {
    const prediction = predictions?.find((item) => item.medicine_id === reminder.medicine_id)
    if (prediction) openDetails(prediction)
  }

  return (
    <DashboardLayout role="patient" dueReminderCount={pendingReminders.length}>
      <PageHeading
        eyebrow="Stock and supply"
        title="Refill management"
        description="Review recorded stock, schedule-based supply estimates, reminder timing, and refill history."
        action={<button className="button button-secondary" type="button" onClick={() => { setIsLoading(true); void loadRefillData() }} disabled={isLoading}><RefreshCw size={16} /> Refresh</button>}
      />
      {(error || success) && <div className="refill-feedback" aria-live="polite">
        {error && <Notice variant="error">{error}</Notice>}
        {success && <Notice variant="success">{success}</Notice>}
      </div>}
      <div className="refill-metrics-grid">
        <MetricCard label="Medicines tracked" value={isLoading ? '—' : predictions?.length ?? 0} detail="From your saved medicine records" icon={Pill} tone="blue" />
        <MetricCard label="Refill needed" value={isLoading ? '—' : neededCount} detail="At or below the engine's refill threshold" icon={AlertTriangle} tone="orange" />
        <MetricCard label="Running low" value={isLoading ? '—' : upcomingCount} detail="Estimated supply is approaching the threshold" icon={CalendarClock} tone="purple" />
        <MetricCard label="Reminders to review" value={isLoading ? '—' : pendingReminders.length} detail="Unacknowledged refill reminders" icon={BellRing} tone="green" />
      </div>

      <Panel title="Medicine stock overview" subtitle="Only recorded quantities and schedule-based estimates are shown.">
        {isLoading ? <p className="refill-empty" role="status">Loading medicine stock…</p> : error && !predictions ? null : !predictions?.length ? (
          <div className="refill-empty"><Package size={28} /><p>No medicine records are available for this account.</p><p>Add a medicine with a stock count to start tracking supply.</p></div>
        ) : (
          <div className="refill-stock-grid">
            {predictions.map((prediction) => (
              <button className={`refill-stock-card refill-stock-${prediction.refill_status}`} key={prediction.medicine_id} type="button" onClick={() => openDetails(prediction)}>
                <span className="refill-stock-card-top"><span className="refill-stock-icon"><Pill size={18} /></span><span className="refill-status-badge">{refillLabel(prediction)}</span></span>
                <strong className="refill-stock-name">{prediction.medicine_name}</strong>
                <span className="refill-stock-main">{formatQuantity(prediction.available_quantity, prediction.quantity_unit)} <small>estimated available</small></span>
                <span className="refill-stock-meta">Recorded: {formatQuantity(prediction.starting_quantity, prediction.quantity_unit)}</span>
                <span className="refill-stock-meta">{prediction.remaining_days == null ? 'Days left unavailable' : `${Math.ceil(prediction.remaining_days)} estimated days left`}</span>
                <span className="refill-stock-meta">Depletion: {formatDate(prediction.estimated_depletion_date)}</span>
                <span className="refill-stock-open">Stock details <ChevronRight size={15} /></span>
              </button>
            ))}
          </div>
        )}
        <p className="refill-method-note">Available stock subtracts only doses confirmed as taken since the last stock count. Future consumption is estimated from active saved schedules; missed, pending, and postponed doses are not treated as consumed.</p>
      </Panel>

      <Panel title="Low stock alerts" subtitle="Select an alert to review its stock count, schedule assumptions, or reminder timing.">
        {isLoading ? <p className="refill-empty">Checking your stock…</p> : error && !predictions ? null : lowStock.length === 0 ? (
          <div className="refill-empty"><Check size={25} /><p>No low-stock alerts from the current saved quantities and schedules.</p></div>
        ) : (
          <div className="refill-alert-list">{lowStock.map((prediction) => <button type="button" key={prediction.medicine_id} onClick={() => openDetails(prediction)}><span className="refill-alert-icon"><AlertTriangle size={17} /></span><span><strong>{prediction.medicine_name}: {refillLabel(prediction)}</strong><small>{prediction.remaining_days == null ? prediction.prediction_note : `${Math.ceil(prediction.remaining_days)} estimated days remaining · depletion ${formatDate(prediction.estimated_depletion_date)}`}</small></span><ChevronRight size={17} /></button>)}</div>
        )}
      </Panel>

      <Panel title="Refill reminders" subtitle="Acknowledge reminders and review their delivery state.">
        {isLoading ? <p className="refill-empty">Loading refill reminders…</p> : error && !reminders ? null : !reminders?.length ? (
          <div className="refill-empty"><BellRing size={25} /><p>No refill reminders have been recorded yet.</p><p>Reminders are created from your stock, active schedules, and selected lead time.</p></div>
        ) : (
          <ul className="refill-reminder-list">{reminders.map((reminder) => (
            <li className={`refill-reminder refill-reminder-${reminder.status}`} key={reminder.id}>
              <button type="button" className="refill-reminder-open" onClick={() => focusReminderMedicine(reminder)}>
                <span className="refill-reminder-icon"><BellRing size={17} /></span>
                <span><strong>{reminder.medicine_name}</strong><small>{formatQuantity(reminder.available_quantity, reminder.quantity_unit)} recorded · estimated depletion {formatDate(reminder.estimated_depletion_date)}</small><small>{refillDeliveryMessage(reminder.delivery_status)}</small></span>
                <span className="refill-reminder-state">{reminder.status === 'resolved' ? 'Completed' : reminder.status === 'acknowledged' ? 'Acknowledged' : 'Needed'}</span>
              </button>
              {reminder.status === 'pending' && <button className="button button-secondary refill-acknowledge" type="button" disabled={busyReminderId === reminder.id} onClick={() => void acknowledge(reminder)}>{busyReminderId === reminder.id ? 'Saving…' : 'Acknowledge'}</button>}
            </li>
          ))}</ul>
        )}
      </Panel>

      <Panel title="Refill history" subtitle="Previously generated reminder events and their final status.">
        {isLoading ? <p className="refill-empty">Loading refill history…</p> : error && !reminders ? null : !reminders?.length ? (
          <div className="refill-empty"><Clock3 size={25} /><p>There is no refill history to show yet.</p></div>
        ) : (
          <div className="refill-history-table-wrap"><table className="refill-history-table"><thead><tr><th>Medicine</th><th>Recorded stock</th><th>Estimated depletion</th><th>Reminder status</th><th>Delivery</th><th>Created</th></tr></thead><tbody>{reminders.map((reminder) => <tr key={reminder.id}><th scope="row"><button type="button" onClick={() => focusReminderMedicine(reminder)}>{reminder.medicine_name}</button></th><td>{formatQuantity(reminder.available_quantity, reminder.quantity_unit)}</td><td>{formatDate(reminder.estimated_depletion_date)}</td><td><span className={`refill-history-status refill-history-status-${reminder.status}`}>{reminder.status === 'resolved' ? 'Completed' : reminder.status === 'acknowledged' ? 'Acknowledged' : 'Needed'}</span></td><td>{refillDeliveryMessage(reminder.delivery_status)}</td><td>{new Date(reminder.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>
        )}
      </Panel>

      {selected && <div className="refill-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetails() }}>
        <section className="refill-modal" role="dialog" aria-modal="true" aria-labelledby="refill-detail-title">
          <header><div><p>Stock details</p><h2 id="refill-detail-title">{selected.medicine_name}</h2></div><button type="button" className="refill-modal-close" onClick={closeDetails} aria-label="Close stock details"><X size={19} /></button></header>
          <div className="refill-detail-summary">
            <span><small>Recorded quantity</small><strong>{formatQuantity(selected.starting_quantity, selected.quantity_unit)}</strong></span>
            <span><small>Estimated available</small><strong>{formatQuantity(selected.available_quantity, selected.quantity_unit)}</strong></span>
            <span><small>Estimated supply</small><strong>{selected.remaining_days == null ? 'Unavailable' : `${Math.ceil(selected.remaining_days)} days`}</strong></span>
            <span><small>Depletion date</small><strong>{formatDate(selected.estimated_depletion_date)}</strong></span>
          </div>
          <p className="refill-detail-note">Estimated available stock uses confirmed taken doses since {new Date(selected.quantity_as_of).toLocaleDateString()}. Enter a fresh physical count below; the estimate is not saved as a confirmed count.</p>
          <form className="refill-stock-form" onSubmit={(event) => void saveStock(event)}>
            <h3>Update physical stock</h3>
            <label>Current quantity<input type="number" min="0.01" max="99999999.99" step="0.01" required value={stockQuantity} onChange={(event) => setStockQuantity(event.target.value)} placeholder="Count the supply on hand" /></label>
            <label>Stock unit<select required value={stockUnit} onChange={(event) => setStockUnit(event.target.value)}><option value="">Choose unit</option>{STOCK_UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}</select></label>
            <button className="button" type="submit" disabled={isSavingStock}>{isSavingStock ? 'Saving stock…' : 'Save stock count'}</button>
          </form>
          <form className="refill-reminder-preference" onSubmit={(event) => void saveReminderPreference(event)}>
            <h3>Refill reminder timing</h3>
            <p>Choose when PillSync should create a reminder before estimated depletion.</p>
            <label>Notify me<select value={leadDays} onChange={(event) => setLeadDays(event.target.value)}><option value="">Use application default</option>{[1, 3, 5, 7, 10, 14, 21, 30].map((days) => <option key={days} value={days}>{days} {days === 1 ? 'day' : 'days'} before</option>)}</select></label>
            <button className="button button-secondary" type="submit" disabled={isSavingLead}>{isSavingLead ? 'Saving preference…' : 'Save reminder preference'}</button>
          </form>
          {selected.prediction_note && <p className="refill-detail-note">{selected.prediction_note}</p>}
          {selected.dosage_warnings?.map((warning) => <p className="refill-detail-warning" key={warning}>{warning}</p>)}
          {(error || success) && <div className="refill-modal-feedback">{error && <Notice variant="error">{error}</Notice>}{success && <Notice variant="success">{success}</Notice>}</div>}
        </section>
      </div>}
    </DashboardLayout>
  )
}

export default RefillManagementPage
