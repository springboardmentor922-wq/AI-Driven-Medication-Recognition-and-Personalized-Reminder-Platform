import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Archive,
  Check,
  Edit3,
  Filter,
  History,
  LoaderCircle,
  PackagePlus,
  Pill,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import api from '../services/api'
import './MedicationManager.css'

const localToday = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

const blank = () => ({
  name: '',
  medicine_type: 'Tablet',
  dosage: '',
  quantity: '',
  frequency: 'Once daily',
  health_condition: '',
  start_date: localToday(),
  end_date: '',
  instructions: '',
})

const message = (e) => {
  const d = e?.response?.data?.detail

  return typeof d === 'string'
    ? d
    : Array.isArray(d)
      ? d.map(x => x.msg).join(', ')
      : e?.message || 'Something went wrong.'
}

const dateText = (v) =>
  v
    ? new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(`${v}T00:00:00`))
    : 'No end date'

function MedicineForm({ item, saving, close, save }) {
  const [form, setForm] = useState(item || blank())
  const [error, setError] = useState('')

  const set = (key, value) =>
    setForm(old => ({ ...old, [key]: value }))

  function submit(e) {
    e.preventDefault()
    setError('')

    const name = form.name.trim()
    const dosage = form.dosage.trim()
    const frequency = form.frequency.trim()

    if (!name || !dosage || !frequency) {
      setError('Medicine name, dosage and frequency are required.')
      return
    }

    if (form.end_date && form.end_date < form.start_date) {
      setError('End date cannot be earlier than start date.')
      return
    }

    const quantity =
      form.quantity === '' || form.quantity === null
        ? null
        : Number(form.quantity)

    if (
      quantity !== null &&
      (!Number.isSafeInteger(quantity) || quantity < 0)
    ) {
      setError('Total quantity must be a non-negative whole number.')
      return
    }

    save({
      ...form,
      name,
      dosage,
      frequency,
      quantity,
      medicine_type: form.medicine_type?.trim() || null,
      health_condition: form.health_condition?.trim() || null,
      end_date: form.end_date || null,
      instructions: form.instructions?.trim() || null,
    })
  }

  return (
    <div
      className="mm-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !saving) close()
      }}
    >
      <section
        className="mm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mm-dialog-title"
      >
        <header className="mm-dialog-head">
          <div>
            <span className="mm-kicker">PERSONAL MEDICATION LIBRARY</span>
            <h2 id="mm-dialog-title">
              {item ? 'Edit medicine' : 'Add medicine'}
            </h2>
            <p>Enter the details from your prescription.</p>
          </div>

          <button
            type="button"
            className="mm-icon-btn"
            onClick={close}
            disabled={saving}
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </header>

        <form onSubmit={submit}>
          <div className="mm-form-grid">
            <label className="mm-field mm-wide">
              Medicine name *
              <input
                required
                maxLength="150"
                value={form.name}
                onChange={e => set('name', e.target.value)}
                placeholder="e.g. Paracetamol"
              />
            </label>

            <label className="mm-field">
              Medicine type
              <select
                value={form.medicine_type || ''}
                onChange={e => set('medicine_type', e.target.value)}
              >
                {[
                  'Tablet',
                  'Capsule',
                  'Syrup',
                  'Injection',
                  'Inhaler',
                  'Drops',
                  'Cream',
                  'Other',
                ].map(v => <option key={v}>{v}</option>)}
              </select>
            </label>

            <label className="mm-field">
              Dosage *
              <input
                required
                maxLength="100"
                value={form.dosage}
                onChange={e => set('dosage', e.target.value)}
                placeholder="e.g. 500 mg"
              />
            </label>

            <label className="mm-field">
              Total quantity (tablets/units)
              <input
                type="number"
                min="0"
                step="1"
                value={form.quantity ?? ''}
                onChange={e => set('quantity', e.target.value)}
                placeholder="e.g. 30"
              />
              <span className="mm-field-hint">
                Total number of tablets or units available.
              </span>
            </label>

            <label className="mm-field">
              Frequency *
              <input
                required
                maxLength="100"
                value={form.frequency}
                onChange={e => set('frequency', e.target.value)}
                placeholder="e.g. Twice daily"
              />
            </label>

            <label className="mm-field mm-wide">
              Health condition / reason
              <input
                maxLength="200"
                value={form.health_condition || ''}
                onChange={e => set('health_condition', e.target.value)}
                placeholder="Optional"
              />
            </label>

            <label className="mm-field">
              Start date *
              <input
                type="date"
                required
                value={form.start_date}
                onChange={e => set('start_date', e.target.value)}
              />
            </label>

            <label className="mm-field">
              End date
              <input
                type="date"
                min={form.start_date}
                value={form.end_date || ''}
                onChange={e => set('end_date', e.target.value)}
              />
            </label>

            <label className="mm-field mm-wide">
              Instructions
              <textarea
                rows="3"
                value={form.instructions || ''}
                onChange={e => set('instructions', e.target.value)}
                placeholder="Optional instructions"
              />
            </label>

            {item && (
              <label className="mm-active mm-wide">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_active)}
                  onChange={e => set('is_active', e.target.checked)}
                />
                Medication is active
              </label>
            )}
          </div>

          {error && <p className="mm-error">{error}</p>}

          <footer className="mm-form-actions">
            <button
              type="button"
              className="mm-btn mm-secondary"
              onClick={close}
              disabled={saving}
            >
              Cancel
            </button>

            <button className="mm-btn mm-primary" disabled={saving}>
              {saving
                ? <LoaderCircle className="mm-spin" />
                : <Check size={16} />}
              {saving
                ? 'Saving...'
                : item
                  ? 'Save changes'
                  : 'Add medicine'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

export default function MedicationManager() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [refillView, setRefillView] = useState(null)
  const [refillQuantity, setRefillQuantity] = useState('')
  const [refillNotes, setRefillNotes] = useState('')
  const [refillSaving, setRefillSaving] = useState(false)
  const [refillHistory, setRefillHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [refillError, setRefillError] = useState('')

  useEffect(() => {
    let alive = true


    api.get('/api/medications/')
      .then(r => {
        if (alive) {
          setItems(Array.isArray(r.data) ? r.data : [])
        }
      })
      .catch(e => {
        if (alive) setLoadError(message(e))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
  }, [refresh])

  const counts = useMemo(() => ({
    total: items.length,
    active: items.filter(x => x.is_active).length,
    discontinued: items.filter(x => !x.is_active).length,
  }), [items])

  const shown = useMemo(() => items.filter(x => {
    const statusMatch =
      filter === 'all' ||
      (filter === 'active' && x.is_active) ||
      (filter === 'discontinued' && !x.is_active)

    const text = [
      x.name,
      x.medicine_type,
      x.dosage,
      x.frequency,
      x.health_condition,
    ].filter(Boolean).join(' ').toLowerCase()

    return statusMatch && text.includes(query.trim().toLowerCase())
  }), [items, filter, query])

  async function save(payload) {
    setSaving(true)
    setError('')

    try {
      if (editing) {
        const r = await api.put(
          `/api/medications/${editing.id}`,
          payload,
        )

        setItems(old =>
          old.map(x => x.id === editing.id ? r.data : x),
        )
      } else {
        const r = await api.post('/api/medications/', payload)
        setItems(old => [r.data, ...old])
      }

      setFormOpen(false)
      setEditing(null)
    } catch (e) {
      setError(message(e))
    } finally {
      setSaving(false)
    }
  }

  async function toggle(item) {

    if (
      !window.confirm(
        item.is_active
          ? `Discontinue "${item.name}"? Its active schedules will also be deactivated.`
          : `Reactivate "${item.name}"? Its schedules will remain inactive until you reactivate them separately.`,
      )
    ) return

    setBusy(item.id)
    setError('')

    try {
      const r = await api.put(
        `/api/medications/${item.id}`,
        { is_active: !item.is_active },
      )

      setItems(old =>
        old.map(x => x.id === item.id ? r.data : x),
      )
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(null)
    }
  }

  async function archive(item) {
    if (!item.is_active) return

    const confirmed = window.confirm(
      `Archive "${item.name}"?\n\nThe medicine will be marked as discontinued. Its medication record, schedules and reminder history will be retained. Active schedules will be deactivated.`,
    )

    if (!confirmed) return

    setBusy(item.id)
    setError('')

    try {
      await api.delete(`/api/medications/${item.id}`)

      // The backend archives instead of permanently deleting.
      // Keep the record visible in the discontinued list.
      setItems(old =>
        old.map(x =>
          x.id === item.id
            ? { ...x, is_active: false }
            : x,
        ),
      )
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(null)
    }
  }

  function openEdit(item) {
    setEditing({
      ...item,
      quantity: item.quantity ?? '',
      end_date: item.end_date || '',
    })

    setFormOpen(true)
    setError('')
  }

  async function openRefill(item) {
    setRefillView({ item, mode: 'record' })
    setRefillQuantity('')
    setRefillNotes('')
    setRefillError('')
  }

  async function openRefillHistory(item) {
    setRefillView({ item, mode: 'history' })
    setRefillHistory([])
    setHistoryLoading(true)
    setRefillError('')

    try {
      const response = await api.get(
        `/api/medications/${item.id}/refills`,
      )
      setRefillHistory(Array.isArray(response.data) ? response.data : [])
    } catch (e) {
      setRefillError(message(e))
    } finally {
      setHistoryLoading(false)
    }
  }

  async function submitRefill(e) {
    e.preventDefault()

    const quantity = Number(refillQuantity)

    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 100000) {
      setRefillError('Enter a whole number between 1 and 100000.')
      return
    }

    if (!refillView?.item) return

    setRefillSaving(true)
    setRefillError('')

    try {
      const response = await api.post(
        `/api/medications/${refillView.item.id}/refills`,
        {
          quantity_added: quantity,
          notes: refillNotes.trim() || null,
        },
      )

      const saved = response.data
      const updatedItem = {
        ...refillView.item,
        quantity: saved.quantity_after,
      }

      setItems(old =>
        old.map(item =>
          item.id === saved.medication_id
            ? { ...item, quantity: saved.quantity_after }
            : item,
        ),
      )

      setRefillQuantity('')
      setRefillNotes('')

      await openRefillHistory(updatedItem)
    } catch (e) {
      setRefillError(message(e))
    } finally {
      setRefillSaving(false)
    }
  }

  return (
    <section className="mm-page">
      <div className="mm-heading">
        <div>
          <span className="mm-kicker">
            <Pill size={14} />
            YOUR PERSONAL MEDICATION LIBRARY
          </span>
          <h1>My medicines</h1>
          <p>
            Keep your medication details organized in one secure place.
          </p>
        </div>

        <button
          className="mm-btn mm-primary"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
            setError('')
          }}
        >
          <Plus size={17} />
          Add medicine
        </button>
      </div>

      <div className="mm-note">
        <ShieldCheck size={17} />
        Record medicines according to your healthcare professional's
        instructions. PillSync does not prescribe medication.
      </div>

      {error && (
        <div className="mm-alert" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button
            onClick={() => setError('')}
            aria-label="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="mm-stats">
        <article>
          <small>Total medicines</small>
          <strong>{counts.total}</strong>
        </article>

        <article>
          <small>Active</small>
          <strong>{counts.active}</strong>
        </article>

        <article>
          <small>Discontinued</small>
          <strong>{counts.discontinued}</strong>
        </article>
      </div>

      <div className="mm-tools">
        <label className="mm-search">
          <Search size={17} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search medicine, dosage or condition..."
          />
        </label>

        <label className="mm-filter">
          <Filter size={16} />
          <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
          >
            <option value="all">All medicines</option>
            <option value="active">Active</option>
            <option value="discontinued">Discontinued</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div className="mm-state">
          <LoaderCircle className="mm-spin" size={27} />
          <strong>Loading your medicines...</strong>
        </div>
      ) : loadError ? (
        <div className="mm-state">
          <AlertCircle size={27} />
          <strong>Couldn't load your medicines</strong>
          <p>{loadError}</p>
          <button
            className="mm-btn mm-secondary"
            onClick={() => setRefresh(x => x + 1)}
          >
            Try again
          </button>
        </div>
      ) : shown.length === 0 ? (
        <div className="mm-state">
          <span className="mm-empty-icon">
            <Pill size={27} />
          </span>

          <strong>
            {items.length
              ? 'No matching medicines'
              : 'Your medicine list is empty'}
          </strong>

          <p>
            {items.length
              ? 'Try another search or status filter.'
              : 'Add your first medicine to organize your medication routine.'}
          </p>

          {!items.length && (
            <button
              className="mm-btn mm-primary"
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus size={16} />
              Add your first medicine
            </button>
          )}
        </div>
      ) : (
        <div className="mm-grid">
          {shown.map(item => (
            <article
              className={`mm-card ${!item.is_active ? 'mm-card-discontinued' : ''}`}
              key={item.id}
              aria-busy={busy === item.id}
            >
              <div className="mm-card-top">
                <span className="mm-pill-icon">
                  <Pill size={21} />
                </span>

                <span
                  className={`mm-status ${item.is_active ? 'is-active' : 'is-discontinued'}`}
                >
                  {item.is_active ? 'Active' : 'Discontinued'}
                </span>
              </div>

              <h3>{item.name}</h3>

              <p className="mm-subtitle">
                {item.medicine_type || 'Medication'} · {item.dosage}
              </p>

              <div className="mm-details">
                <div>
                  <small>Frequency</small>
                  <strong>{item.frequency}</strong>
                </div>

                <div>
                  <small>Total quantity</small>
                  <strong>
                    {item.quantity ?? 'Not specified'}
                    {item.quantity !== null && item.quantity !== undefined
                      ? ' units'
                      : ''}
                  </strong>
                </div>

                <div>
                  <small>Start date</small>
                  <strong>{dateText(item.start_date)}</strong>
                </div>

                <div>
                  <small>End date</small>
                  <strong>{dateText(item.end_date)}</strong>
                </div>
              </div>

              <div className="mm-stock-panel">
                <div className="mm-stock-heading">
                  <span>Current stock</span>
                  {item.quantity === null || item.quantity === undefined ? (
                    <span className="mm-stock-unset">Opening stock not recorded</span>
                  ) : item.quantity <= 5 ? (
                    <span className="mm-stock-low">Low stock</span>
                  ) : (
                    <span className="mm-stock-ok">Stock available</span>
                  )}
                </div>

                <strong className="mm-stock-number">
                  {item.quantity ?? '—'}
                  <small>
                    {item.quantity === null || item.quantity === undefined
                      ? ' units'
                      : item.quantity === 1 ? ' unit remaining' : ' units remaining'}
                  </small>
                </strong>

                {item.quantity === null || item.quantity === undefined ? (
                  <p className="mm-stock-help">
                    Edit this medicine and record its opening stock before adding a refill.
                  </p>
                ) : null}

                <div className="mm-refill-actions">
                  <button
                    type="button"
                    onClick={() => openRefill(item)}
                    disabled={!item.is_active || item.quantity === null || item.quantity === undefined}
                  >
                    <PackagePlus size={14} />
                    Record refill
                  </button>

                  <button
                    type="button"
                    onClick={() => openRefillHistory(item)}
                  >
                    <History size={14} />
                    Refill history
                  </button>
                </div>
              </div>

              {item.health_condition && (
                <p className="mm-extra">
                  Reason: {item.health_condition}
                </p>
              )}

              {item.instructions && (
                <p className="mm-extra">
                  Instructions: {item.instructions}
                </p>
              )}

              {!item.is_active && (
                <p className="mm-archive-note">
                  This medicine is discontinued. Its saved record is retained.
                </p>
              )}

              <div className="mm-card-actions">
                <button onClick={() => openEdit(item)}>
                  <Edit3 size={14} />
                  Edit
                </button>

                <button
                  onClick={() => toggle(item)}
                  disabled={busy === item.id}
                >
                  <Archive size={14} />
                  {item.is_active ? 'Deactivate' : 'Reactivate'}
                </button>

                {item.is_active && (
                  <button
                    className="mm-archive"
                    onClick={() => archive(item)}
                    disabled={busy === item.id}
                  >
                    <Archive size={14} />
                    Archive
                  </button>
                )}
              </div>

              {busy === item.id && (
                <div className="mm-busy">
                  <LoaderCircle className="mm-spin" />
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {refillView && (
        <div
          className="mm-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget && !refillSaving) {
              setRefillView(null)
              setRefillError('')
            }
          }}
        >
          <section
            className="mm-dialog mm-refill-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mm-refill-title"
          >
            <header className="mm-dialog-head">
              <div>
                <span className="mm-kicker">MEDICATION STOCK MANAGEMENT</span>
                <h2 id="mm-refill-title">
                  {refillView.mode === 'record' ? 'Record a refill' : 'Refill history'}
                </h2>
                <p>{refillView.item.name}</p>
              </div>

              <button
                type="button"
                className="mm-icon-btn"
                onClick={() => {
                  if (!refillSaving) {
                    setRefillView(null)
                    setRefillError('')
                  }
                }}
                disabled={refillSaving}
                aria-label="Close refill window"
              >
                <X size={19} />
              </button>
            </header>

            {refillError && (
              <div className="mm-refill-error" role="alert">
                <AlertCircle size={15} />
                {refillError}
              </div>
            )}

            {refillView.mode === 'record' ? (
              <form onSubmit={submitRefill}>
                <div className="mm-refill-current">
                  Current stock
                  <strong>{refillView.item.quantity} units</strong>
                </div>

                <label className="mm-field">
                  Quantity received *
                  <input
                    type="number"
                    min="1"
                    max="100000"
                    step="1"
                    required
                    value={refillQuantity}
                    onChange={e => setRefillQuantity(e.target.value)}
                    placeholder="e.g. 30"
                  />
                  <span className="mm-field-hint">
                    Enter the number of tablets or units added.
                  </span>
                </label>

                <label className="mm-field mm-refill-notes">
                  Notes
                  <textarea
                    rows="3"
                    maxLength="500"
                    value={refillNotes}
                    onChange={e => setRefillNotes(e.target.value)}
                    placeholder="Optional refill notes"
                  />
                </label>

                {refillQuantity &&
                  Number.isSafeInteger(Number(refillQuantity)) &&
                  Number(refillQuantity) > 0 &&
                  Number(refillQuantity) <= 100000 && (
                    <div className="mm-refill-preview">
                      New stock after refill
                      <strong>
                        {refillView.item.quantity + Number(refillQuantity)} units
                      </strong>
                    </div>
                  )}

                <footer className="mm-form-actions">
                  <button
                    type="button"
                    className="mm-btn mm-secondary"
                    onClick={() => setRefillView(null)}
                    disabled={refillSaving}
                  >
                    Cancel
                  </button>

                  <button
                    className="mm-btn mm-primary"
                    disabled={refillSaving}
                  >
                    {refillSaving
                      ? <LoaderCircle className="mm-spin" size={16} />
                      : <Check size={16} />}
                    {refillSaving ? 'Saving refill...' : 'Save refill'}
                  </button>
                </footer>
              </form>
            ) : (
              <div className="mm-history-content">
                {historyLoading ? (
                  <div className="mm-state">
                    <LoaderCircle className="mm-spin" size={24} />
                    <strong>Loading refill history...</strong>
                  </div>
                ) : refillHistory.length === 0 ? (
                  <div className="mm-state">
                    <PackagePlus size={25} />
                    <strong>No refill records yet</strong>
                    <p>Future stock additions will appear here.</p>
                  </div>
                ) : (
                  <div className="mm-history-list">
                    {refillHistory.map(record => (
                      <article className="mm-history-item" key={record.id}>
                        <div className="mm-history-icon">
                          <PackagePlus size={17} />
                        </div>

                        <div className="mm-history-main">
                          <strong>+{record.quantity_added} units</strong>
                          <span>
                            {record.recorded_at
                              ? new Intl.DateTimeFormat('en-IN', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                }).format(new Date(record.recorded_at))
                              : 'Date unavailable'}
                          </span>
                          {record.notes && <p>{record.notes}</p>}
                        </div>

                        <div className="mm-history-stock">
                          <small>{record.quantity_before} → {record.quantity_after}</small>
                          <span>Stock</span>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {refillView.mode === 'history' && (
              <footer className="mm-form-actions">
                <button
                  type="button"
                  className="mm-btn mm-secondary"
                  onClick={() => setRefillView(null)}
                >
                  Close
                </button>

                {refillView.item.is_active &&
                  refillView.item.quantity !== null &&
                  refillView.item.quantity !== undefined && (
                    <button
                      type="button"
                      className="mm-btn mm-primary"
                      onClick={() => openRefill(refillView.item)}
                    >
                      <PackagePlus size={15} />
                      Record refill
                    </button>
                  )}
              </footer>
            )}
          </section>
        </div>
      )}

      {formOpen && (
        <MedicineForm
          key={editing?.id || 'new'}
          item={editing}
          saving={saving}
          close={() => {
            if (!saving) {
              setFormOpen(false)
              setEditing(null)
            }
          }}
          save={save}
        />
      )}
    </section>
  )
}
