import { useEffect, useState } from 'react'
import { Pencil, Plus, Search, X } from 'lucide-react'
import {
  createMyMedicine,
  discontinueMyMedicine,
  getMyMedicineScans,
  getMyMedicines,
  getPatientHealthConditions,
  updateMyMedicine,
} from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { Panel } from './DashboardComponents.jsx'
import Notice from './Notice.jsx'
import './PatientMedicines.css'

const EMPTY_FORM = {
  medicine_name: '',
  medicine_type: 'tablet',
  dosage: '',
  total_quantity: '',
  quantity_unit: '',
  frequency: '',
  health_condition: '',
  start_date: '',
  end_date: '',
  instructions: '',
  is_active: true,
}

const MEDICINE_TYPES = [
  'tablet',
  'capsule',
  'syrup',
  'liquid',
  'injection',
  'drops',
  'cream',
  'inhaler',
  'patch',
  'other',
]

function notifyMedicinesChanged() {
  window.dispatchEvent(new Event('pillsync:medicines-changed'))
}

function medicineToForm(medicine) {
  return {
    medicine_name: medicine.medicine_name,
    medicine_type: medicine.medicine_type,
    dosage: medicine.dosage,
    total_quantity: String(medicine.total_quantity),
    quantity_unit: medicine.quantity_unit || '',
    frequency: medicine.frequency,
    health_condition: medicine.health_condition
      ? String(medicine.health_condition)
      : '',
    start_date: medicine.start_date,
    end_date: medicine.end_date || '',
    instructions: medicine.instructions || '',
    is_active: medicine.is_active,
  }
}

function PatientMedicines() {
  const { user, token } = useAuth()
  const [medicines, setMedicines] = useState([])
  const [scanHistory, setScanHistory] = useState([])
  const [conditions, setConditions] = useState([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingMedicine, setEditingMedicine] = useState(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [scanHistoryError, setScanHistoryError] = useState('')
  const [conditionError, setConditionError] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      try {
        const filters = {
          medicine_name: search,
          is_active:
            statusFilter === 'all' ? undefined : statusFilter === 'active',
        }
        const records = await getMyMedicines(token, filters)
        if (active) setMedicines(records)
      } catch (requestError) {
        if (active) {
          setLoadError(
            requestError.message || 'Unable to load your medicines.',
          )
        }
      } finally {
        if (active) setIsLoading(false)
      }
    }, search ? 250 : 0)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [token, search, statusFilter, refreshKey])

  useEffect(() => {
    let active = true
    getMyMedicineScans(token)
      .then((records) => {
        if (active) {
          setScanHistory(records)
          setScanHistoryError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setScanHistoryError(
            requestError.message || 'Unable to load confirmed scan details.',
          )
        }
      })
    return () => {
      active = false
    }
  }, [token, refreshKey])

  useEffect(() => {
    let active = true
    getPatientHealthConditions(token, user.id)
      .then((records) => {
        if (active) setConditions(records)
      })
      .catch((requestError) => {
        if (active) {
          setConditionError(
            requestError.message || 'Unable to load health conditions.',
          )
        }
      })
    return () => {
      active = false
    }
  }, [token, user.id])

  function resetForm() {
    setForm(EMPTY_FORM)
    setEditingMedicine(null)
    setIsFormOpen(false)
  }

  function startAdding() {
    setError('')
    setMessage('')
    setForm(EMPTY_FORM)
    setEditingMedicine(null)
    setIsFormOpen(true)
  }

  function startEditing(medicine) {
    setError('')
    setMessage('')
    setEditingMedicine(medicine)
    setForm(medicineToForm(medicine))
    setIsFormOpen(true)
  }

  function handleFieldChange(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  function handleSearchChange(event) {
    setLoadError('')
    setIsLoading(true)
    setSearch(event.target.value)
  }

  function handleStatusFilterChange(event) {
    setLoadError('')
    setIsLoading(true)
    setStatusFilter(event.target.value)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setIsSaving(true)

    const medicine = {
      ...form,
      total_quantity: form.total_quantity,
      health_condition: form.health_condition
        ? Number(form.health_condition)
        : null,
      end_date: form.end_date || null,
      instructions: form.instructions.trim() || null,
    }

    try {
      if (editingMedicine) {
        await updateMyMedicine(token, editingMedicine.id, medicine)
        setMessage('Medicine updated.')
      } else {
        await createMyMedicine(token, medicine)
        setMessage('Medicine added.')
      }
      notifyMedicinesChanged()
      resetForm()
      setLoadError('')
      setIsLoading(true)
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message || 'Unable to save this medicine.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDiscontinue(medicine) {
    if (
      !window.confirm(
        `Mark ${medicine.medicine_name} as discontinued? It will remain in your records.`,
      )
    ) {
      return
    }

    setError('')
    setMessage('')
    try {
      await discontinueMyMedicine(token, medicine.id)
      setMessage(`${medicine.medicine_name} marked as discontinued.`)
      notifyMedicinesChanged()
      setLoadError('')
      setIsLoading(true)
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message || 'Unable to discontinue this medicine.')
    }
  }

  const latestScanByMedicine = new Map()
  for (const scan of scanHistory) {
    if (!latestScanByMedicine.has(scan.medicine_id)) {
      latestScanByMedicine.set(scan.medicine_id, scan)
    }
  }

  return (
    <Panel
      title="My Medicines"
      subtitle="Manage your medicine details and active status."
      className="patient-medicines-panel"
      id="medications"
      action={
        <button className="button button-small" type="button" onClick={startAdding}>
          <Plus size={15} /> Add medicine
        </button>
      }
    >
      {error && <Notice variant="error">{error}</Notice>}
      {message && <Notice variant="success">{message}</Notice>}
      {conditionError && <Notice variant="error">{conditionError}</Notice>}
      {scanHistoryError && <Notice variant="error">{scanHistoryError}</Notice>}

      {isFormOpen && (
        <form className="medicine-form" onSubmit={handleSubmit}>
          <div className="medicine-form-heading">
            <h3>{editingMedicine ? 'Edit medicine' : 'Add medicine'}</h3>
            <button
              className="medicine-icon-button"
              type="button"
              aria-label="Close medicine form"
              onClick={resetForm}
            >
              <X size={18} />
            </button>
          </div>

          <div className="medicine-form-grid">
            <label>
              Medicine name
              <input
                name="medicine_name"
                required
                maxLength={150}
                value={form.medicine_name}
                onChange={handleFieldChange}
              />
            </label>
            <label>
              Medicine type
              <select
                name="medicine_type"
                required
                value={form.medicine_type}
                onChange={handleFieldChange}
              >
                {!MEDICINE_TYPES.includes(form.medicine_type) && (
                  <option value={form.medicine_type}>{form.medicine_type}</option>
                )}
                {MEDICINE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type[0].toUpperCase() + type.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Dosage
              <input
                name="dosage"
                required
                maxLength={100}
                placeholder="e.g. 10 mg"
                value={form.dosage}
                onChange={handleFieldChange}
              />
            </label>
            <label>
              Stock on hand (as of today)
              <input
                name="total_quantity"
                type="number"
                required
                min="0.01"
                max="99999999.99"
                step="0.01"
                value={form.total_quantity}
                onChange={handleFieldChange}
              />
            </label>
            <label>
              Stock unit
              <select
                name="quantity_unit"
                required
                value={form.quantity_unit}
                onChange={handleFieldChange}
              >
                <option value="">Select stock unit</option>
                {['tablet', 'capsule', 'ml', 'mg', 'mcg', 'g', 'iu', 'dose', 'patch', 'puff', 'drop', 'sachet', 'unit'].map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </select>
            </label>
            <label>
              Frequency
              <input
                name="frequency"
                required
                maxLength={100}
                placeholder="e.g. once daily"
                value={form.frequency}
                onChange={handleFieldChange}
              />
            </label>
            <label>
              Health condition
              <select
                name="health_condition"
                value={form.health_condition}
                onChange={handleFieldChange}
              >
                <option value="">None</option>
                {conditions.map((condition) => (
                  <option key={condition.id} value={condition.id}>
                    {condition.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Start date
              <input
                name="start_date"
                type="date"
                required
                value={form.start_date}
                onChange={handleFieldChange}
              />
            </label>
            <label>
              End date
              <input
                name="end_date"
                type="date"
                min={form.start_date || undefined}
                value={form.end_date}
                onChange={handleFieldChange}
              />
            </label>
            <label className="medicine-instructions">
              Instructions
              <textarea
                name="instructions"
                maxLength={4000}
                rows={3}
                placeholder="Optional instructions"
                value={form.instructions}
                onChange={handleFieldChange}
              />
            </label>
            <label className="medicine-active-toggle">
              <input
                name="is_active"
                type="checkbox"
                checked={form.is_active}
                onChange={handleFieldChange}
              />
              Active medicine
            </label>
          </div>

          <div className="medicine-form-actions">
            <button className="button button-small" type="submit" disabled={isSaving}>
              {isSaving
                ? 'Saving…'
                : editingMedicine
                  ? 'Save changes'
                  : 'Add medicine'}
            </button>
            <button className="text-button" type="button" onClick={resetForm}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="medicine-toolbar">
        <label className="medicine-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search medicines by name"
            placeholder="Search by medicine name"
            value={search}
            onChange={handleSearchChange}
          />
        </label>
        <label className="medicine-filter">
          <span>Status</span>
          <select
            aria-label="Filter medicines by status"
            value={statusFilter}
            onChange={handleStatusFilterChange}
          >
            <option value="all">All medicines</option>
            <option value="active">Active</option>
            <option value="discontinued">Discontinued</option>
          </select>
        </label>
      </div>

      {loadError && <Notice variant="error">{loadError}</Notice>}
      {isLoading ? (
        <p className="medicine-list-message">Loading your medicines…</p>
      ) : medicines.length === 0 ? (
        <p className="medicine-list-message">
          No medicines match your search. Add a medicine or adjust the filters.
        </p>
      ) : (
        <ul className="medicine-list">
          {medicines.map((medicine) => {
            const condition = conditions.find(
              (item) => item.id === medicine.health_condition,
            )
            const latestScan = latestScanByMedicine.get(medicine.id)
            return (
              <li className="medicine-card" key={medicine.id}>
                <div className="medicine-card-heading">
                  <div>
                    <h3>{medicine.medicine_name}</h3>
                    <p>
                      {medicine.medicine_type} · {medicine.dosage}
                    </p>
                  </div>
                  <span
                    className={`medicine-status${medicine.is_active ? ' medicine-status-active' : ''}`}
                  >
                    {medicine.is_active ? 'Active' : 'Discontinued'}
                  </span>
                </div>
                <dl className="medicine-details">
                  <div>
                    <dt>Stock count</dt>
                    <dd>
                      {medicine.total_quantity} {medicine.quantity_unit || '(unit needed)'}
                      <small>Count recorded {new Date(medicine.quantity_updated_at).toLocaleDateString()}</small>
                    </dd>
                  </div>
                  <div>
                    <dt>Frequency</dt>
                    <dd>{medicine.frequency}</dd>
                  </div>
                  <div>
                    <dt>Health condition</dt>
                    <dd>
                      {condition?.name ||
                        (medicine.health_condition
                          ? `Condition #${medicine.health_condition}`
                          : 'None')}
                    </dd>
                  </div>
                  <div>
                    <dt>Dates</dt>
                    <dd>
                      {medicine.start_date}
                      {medicine.end_date ? ` – ${medicine.end_date}` : ' – Ongoing'}
                    </dd>
                  </div>
                </dl>
                {medicine.instructions && (
                  <p className="medicine-instructions-text">
                    {medicine.instructions}
                  </p>
                )}
                {latestScan && (
                  <p className="medicine-scan-summary">
                    Confirmed scan
                    {latestScan.brand_name ? ` · ${latestScan.brand_name}` : ''}
                    {latestScan.expiry_date
                      ? ` · Expires ${latestScan.expiry_date}`
                      : ''}
                    {latestScan.batch_number
                      ? ` · Batch ${latestScan.batch_number}`
                      : ''}
                    {latestScan.manufacturer
                      ? ` · ${latestScan.manufacturer}`
                      : ''}
                  </p>
                )}
                <div className="medicine-card-actions">
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => startEditing(medicine)}
                  >
                    <Pencil size={14} /> Edit
                  </button>
                  {medicine.is_active && (
                    <button
                      className="text-button medicine-discontinue-button"
                      type="button"
                      onClick={() => handleDiscontinue(medicine)}
                    >
                      Discontinue
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

export default PatientMedicines
