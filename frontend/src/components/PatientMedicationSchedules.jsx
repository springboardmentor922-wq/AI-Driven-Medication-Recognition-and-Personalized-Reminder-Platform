import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Clock3, Pencil, Plus, X } from 'lucide-react'
import {
  createMyMedicationSchedule,
  getMyMedicationSchedules,
  getMyMedicines,
  updateMyMedicationSchedule,
} from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { Panel } from './DashboardComponents.jsx'
import Notice from './Notice.jsx'
import './PatientMedicationSchedules.css'

const WEEKDAYS = [
  ['monday', 'Monday'],
  ['tuesday', 'Tuesday'],
  ['wednesday', 'Wednesday'],
  ['thursday', 'Thursday'],
  ['friday', 'Friday'],
  ['saturday', 'Saturday'],
  ['sunday', 'Sunday'],
]

const FREQUENCY_COUNTS = {
  once: 1,
  twice: 2,
  three_times_daily: 3,
}

const TIME_GROUPS = [
  { label: 'Morning', endHour: 12 },
  { label: 'Afternoon', endHour: 17 },
  { label: 'Night', endHour: 24 },
]
const SCHEDULE_MEDICINE_HANDOFF_KEY = 'pillsync:schedule-medicine-id'

function notifySchedulesChanged() {
  window.dispatchEvent(new Event('pillsync:schedules-changed'))
}

function getLocalCalendar() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return {
    date: `${year}-${month}-${day}`,
    weekday: new Intl.DateTimeFormat('en', { weekday: 'long' })
      .format(now)
      .toLowerCase(),
  }
}

function createEmptyForm() {
  return {
    medicine_id: '',
    dosage_per_dose: '',
    frequency: 'once',
    scheduled_times: ['08:00'],
    start_date: getLocalCalendar().date,
    end_date: '',
    repeat_type: 'daily',
    repeat_days: [],
    food_instructions: '',
    is_active: true,
  }
}

function nextAvailableTime(times) {
  const usedTimes = new Set(times)
  const latestHour = times.length
    ? Math.max(...times.map((value) => Number(value.slice(0, 2))))
    : 7
  for (let offset = 1; offset <= 24; offset += 1) {
    const hour = (latestHour + offset) % 24
    const candidate = `${String(hour).padStart(2, '0')}:00`
    if (!usedTimes.has(candidate)) return candidate
  }
  return null
}

function formatTime(value) {
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number)
  const period = hours >= 12 ? 'PM' : 'AM'
  const hour = hours % 12 || 12
  return `${hour}:${String(minutes).padStart(2, '0')} ${period}`
}

function formatDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function scheduleAppliesToday(schedule, medicine, today, weekday) {
  return (
    schedule.is_active &&
    medicine?.is_active &&
    schedule.start_date <= today &&
    (!schedule.end_date || schedule.end_date >= today) &&
    (schedule.repeat_type === 'daily' || schedule.repeat_days.includes(weekday))
  )
}

function PatientMedicationSchedules() {
  const { token } = useAuth()
  const [calendar, setCalendar] = useState(getLocalCalendar)
  const [medicines, setMedicines] = useState([])
  const [schedules, setSchedules] = useState([])
  const [form, setForm] = useState(createEmptyForm)
  const [editingSchedule, setEditingSchedule] = useState(null)
  const editingMedicineIdRef = useRef(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [busyScheduleId, setBusyScheduleId] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true

    async function loadScheduleData() {
      setIsLoading(true)
      setLoadError('')
      try {
        const [medicineRecords, scheduleRecords] = await Promise.all([
          getMyMedicines(token),
          getMyMedicationSchedules(token),
        ])
        if (active) {
          setMedicines(medicineRecords)
          setSchedules(scheduleRecords)
          const handoffValue = sessionStorage.getItem(
            SCHEDULE_MEDICINE_HANDOFF_KEY,
          )
          const handoffId = Number(handoffValue)
          if (handoffValue !== null) {
            sessionStorage.removeItem(SCHEDULE_MEDICINE_HANDOFF_KEY)
            const handoffMedicine = medicineRecords.find(
              (medicine) =>
                medicine.id === handoffId &&
                medicine.is_active &&
                Number.isInteger(medicine.id) &&
                medicine.id > 0,
            )
            if (handoffMedicine) {
              setForm((current) => ({
                ...current,
                medicine_id: String(handoffMedicine.id),
              }))
              setIsFormOpen(true)
              setMessage(
                'Medicine saved. Complete the schedule details below.',
              )
              return
            }
            setError(
              'The saved medicine could not be selected. Choose it from the medicine list.',
            )
          }
          const editingMedicineId = editingMedicineIdRef.current
          setForm((current) => {
            const selectedMedicineId = Number(current.medicine_id)
            const selectedMedicineIsAvailable = medicineRecords.some(
              (medicine) =>
                medicine.id === selectedMedicineId &&
                (medicine.is_active ||
                  medicine.id === editingMedicineId),
            )
            if (selectedMedicineIsAvailable) return current

            const firstActiveMedicine = medicineRecords.find(
              (medicine) =>
                medicine.is_active &&
                Number.isInteger(medicine.id) &&
                medicine.id > 0,
            )
            return {
              ...current,
              medicine_id: firstActiveMedicine
                ? String(firstActiveMedicine.id)
                : '',
            }
          })
        }
      } catch (requestError) {
        if (active) {
          setLoadError(
            requestError.message || 'Unable to load medication schedules.',
          )
        }
      } finally {
        if (active) setIsLoading(false)
      }
    }

    loadScheduleData()
    return () => {
      active = false
    }
  }, [token, refreshKey])

  useEffect(() => {
    function refreshMedicines() {
      setRefreshKey((current) => current + 1)
    }

    window.addEventListener('pillsync:medicines-changed', refreshMedicines)
    return () =>
      window.removeEventListener('pillsync:medicines-changed', refreshMedicines)
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentCalendar = getLocalCalendar()
      setCalendar((current) =>
        current.date === currentCalendar.date ? current : currentCalendar,
      )
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const activeMedicines = useMemo(
    () =>
      medicines.filter(
        (medicine) =>
          medicine.is_active &&
          Number.isInteger(medicine.id) &&
          medicine.id > 0,
      ),
    [medicines],
  )
  const scheduleFormMedicines = editingSchedule
    ? medicines.filter(
        (medicine) =>
          Number.isInteger(medicine.id) &&
          medicine.id > 0 &&
          (medicine.is_active || medicine.id === editingSchedule.medicine_id),
      )
    : activeMedicines
  const selectedMedicineId = Number(form.medicine_id)
  const selectedMedicine = scheduleFormMedicines.find(
    (medicine) => medicine.id === selectedMedicineId,
  )
  const hasValidMedicineSelection =
    Number.isInteger(selectedMedicineId) &&
    selectedMedicineId > 0 &&
    Boolean(selectedMedicine)
  const { date: today, weekday } = calendar

  const todayItems = useMemo(
    () =>
      schedules
        .flatMap((schedule) => {
          const medicine = medicines.find(
            (item) => item.id === schedule.medicine_id,
          )
          if (!scheduleAppliesToday(schedule, medicine, today, weekday)) {
            return []
          }
          return schedule.scheduled_times.map((scheduledTime) => ({
            scheduleId: schedule.id,
            medicine,
            scheduledTime: scheduledTime.slice(0, 5),
            dosage: schedule.dosage_per_dose,
          }))
        })
        .sort((first, second) =>
          first.scheduledTime.localeCompare(second.scheduledTime),
        ),
    [medicines, schedules, today, weekday],
  )
  const groupedTodayItems = TIME_GROUPS.map((group, index) => {
    const startHour = index === 0 ? 0 : TIME_GROUPS[index - 1].endHour
    return {
      label: group.label,
      items: todayItems.filter((item) => {
        const hour = Number(item.scheduledTime.slice(0, 2))
        return hour >= startHour && hour < group.endHour
      }),
    }
  }).filter((group) => group.items.length > 0)

  function resetForm() {
    editingMedicineIdRef.current = null
    setForm(createEmptyForm())
    setEditingSchedule(null)
    setIsFormOpen(false)
  }

  function startAdding() {
    editingMedicineIdRef.current = null
    setError('')
    setMessage('')
    setForm({
      ...createEmptyForm(),
      medicine_id: activeMedicines[0] ? String(activeMedicines[0].id) : '',
    })
    setEditingSchedule(null)
    setIsFormOpen(true)
  }

  function startEditing(schedule) {
    setError('')
    setMessage('')
    editingMedicineIdRef.current = schedule.medicine_id
    setEditingSchedule(schedule)
    const medicine = medicines.find((item) => item.id === schedule.medicine_id)
    setForm({
      medicine_id: String(schedule.medicine_id),
      dosage_per_dose: schedule.dosage_per_dose,
      frequency: schedule.frequency,
      scheduled_times: schedule.scheduled_times.map((value) => value.slice(0, 5)),
      start_date: schedule.start_date,
      end_date: schedule.end_date || '',
      repeat_type: schedule.repeat_type,
      repeat_days: [...schedule.repeat_days],
      food_instructions: schedule.food_instructions || '',
      is_active: schedule.is_active && Boolean(medicine?.is_active),
    })
    setIsFormOpen(true)
  }

  function handleFieldChange(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  function handleFrequencyChange(event) {
    const frequency = event.target.value
    const count = FREQUENCY_COUNTS[frequency]
    setForm((current) => {
      if (!count) return { ...current, frequency }
      const scheduledTimes = [...current.scheduled_times]
      while (scheduledTimes.length < count) {
        const nextTime = nextAvailableTime(scheduledTimes)
        if (!nextTime) break
        scheduledTimes.push(nextTime)
      }
      return {
        ...current,
        frequency,
        scheduled_times: scheduledTimes.slice(0, count),
      }
    })
  }

  function handleTimeChange(index, value) {
    setForm((current) => ({
      ...current,
      scheduled_times: current.scheduled_times.map((time, timeIndex) =>
        timeIndex === index ? value : time,
      ),
    }))
  }

  function addScheduledTime() {
    setForm((current) => {
      const nextTime = nextAvailableTime(current.scheduled_times)
      if (!nextTime) return current
      return {
        ...current,
        scheduled_times: [...current.scheduled_times, nextTime],
      }
    })
  }

  function removeScheduledTime(index) {
    setForm((current) => ({
      ...current,
      scheduled_times: current.scheduled_times.filter(
        (_, timeIndex) => timeIndex !== index,
      ),
    }))
  }

  function toggleRepeatDay(day) {
    setForm((current) => {
      const repeatDays = current.repeat_days.includes(day)
        ? current.repeat_days.filter((value) => value !== day)
        : WEEKDAYS.map(([value]) => value).filter(
            (value) => current.repeat_days.includes(value) || value === day,
          )
      return { ...current, repeat_days: repeatDays }
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!hasValidMedicineSelection) {
      setError('Select a valid medicine before saving this schedule.')
      return
    }
    if (
      form.repeat_type === 'selected_days' &&
      form.repeat_days.length === 0
    ) {
      setError('Select at least one day for this schedule.')
      return
    }
    if (new Set(form.scheduled_times).size !== form.scheduled_times.length) {
      setError('Scheduled times must be unique.')
      return
    }

    setIsSaving(true)
    const schedule = {
      medicine_id: selectedMedicineId,
      dosage_per_dose: form.dosage_per_dose.trim(),
      frequency: form.frequency,
      scheduled_times: form.scheduled_times,
      start_date: form.start_date,
      end_date: form.end_date || null,
      repeat_type: form.repeat_type,
      repeat_days: form.repeat_type === 'daily' ? [] : form.repeat_days,
      food_instructions: form.food_instructions.trim() || null,
      is_active: form.is_active,
    }

    try {
      if (editingSchedule) {
        await updateMyMedicationSchedule(token, editingSchedule.id, schedule)
        setMessage('Medication schedule updated.')
      } else {
        await createMyMedicationSchedule(token, schedule)
        setMessage('Medication schedule created.')
      }
      notifySchedulesChanged()
      resetForm()
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message || 'Unable to save this schedule.')
    } finally {
      setIsSaving(false)
    }
  }

  async function toggleScheduleStatus(schedule) {
    setError('')
    setMessage('')
    setBusyScheduleId(schedule.id)
    try {
      await updateMyMedicationSchedule(token, schedule.id, {
        is_active: !schedule.is_active,
      })
      notifySchedulesChanged()
      setMessage(
        schedule.is_active
          ? 'Medication schedule deactivated.'
          : 'Medication schedule activated.',
      )
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      setError(requestError.message || 'Unable to update schedule status.')
    } finally {
      setBusyScheduleId(null)
    }
  }

  return (
    <Panel
      title="Medication Schedule"
      subtitle="Set dose times and manage your medicine routines."
      className="patient-schedules-panel"
      id="schedule"
      action={
        <button
          className="button button-small"
          type="button"
          onClick={startAdding}
          disabled={isLoading}
        >
          <Plus size={15} /> Add schedule
        </button>
      }
    >
      {error && <Notice variant="error">{error}</Notice>}
      {message && <Notice variant="success">{message}</Notice>}
      {loadError && <Notice variant="error">{loadError}</Notice>}

      <section className="schedule-today" aria-labelledby="schedule-today-title">
        <div className="schedule-section-heading">
          <div>
            <h3 id="schedule-today-title">Today&apos;s Medication Schedule</h3>
            <p>{formatDate(today)}</p>
          </div>
          <CalendarDays size={19} aria-hidden="true" />
        </div>
        {isLoading ? (
          <p className="schedule-empty-message">Loading today&apos;s schedule…</p>
        ) : groupedTodayItems.length === 0 ? (
          <p className="schedule-empty-message">
            No active doses are scheduled for today.
          </p>
        ) : (
          <div className="schedule-day-groups">
            {groupedTodayItems.map((group) => (
              <section className="schedule-time-group" key={group.label}>
                <h4>{group.label}</h4>
                <ul>
                  {group.items.map((item) => (
                    <li
                      className="schedule-today-item"
                      key={`${item.scheduleId}-${item.scheduledTime}`}
                    >
                      <span className="schedule-time">
                        <Clock3 size={14} aria-hidden="true" />
                        {formatTime(item.scheduledTime)}
                      </span>
                      <span className="schedule-today-copy">
                        <strong>
                          {item.medicine?.medicine_name || 'Medicine'}
                        </strong>
                        <small>
                          {item.dosage}
                          {item.medicine?.instructions
                            ? ` · ${item.medicine.instructions}`
                            : ''}
                        </small>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>

      {isFormOpen && (
        <form className="schedule-form" onSubmit={handleSubmit}>
          <div className="schedule-form-heading">
            <h3>{editingSchedule ? 'Edit schedule' : 'Add schedule'}</h3>
            <button
              className="schedule-icon-button"
              type="button"
              aria-label="Close schedule form"
              onClick={resetForm}
            >
              <X size={18} />
            </button>
          </div>

          {scheduleFormMedicines.length === 0 ? (
            <p className="schedule-empty-message">
              Add or reactivate a medicine in{' '}
              <a href="#medications">My Medicines</a> before creating a
              schedule.
            </p>
          ) : (
            <>
              <div className="schedule-form-grid">
                <label>
                  Medicine
                  <select
                    name="medicine_id"
                    required
                    value={form.medicine_id}
                    onChange={handleFieldChange}
                  >
                    {scheduleFormMedicines.map((medicine) => (
                      <option
                        key={medicine.id}
                        value={String(medicine.id)}
                      >
                        {medicine.medicine_name}
                        {medicine.is_active ? '' : ' (discontinued)'}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Dosage per dose
                  <input
                    name="dosage_per_dose"
                    required
                    maxLength={100}
                    placeholder="e.g. 1 tablet"
                    value={form.dosage_per_dose}
                    onChange={handleFieldChange}
                  />
                </label>
                <label>
                  Frequency
                  <select
                    name="frequency"
                    required
                    value={form.frequency}
                    onChange={handleFrequencyChange}
                  >
                    <option value="once">Once daily</option>
                    <option value="twice">Twice daily</option>
                    <option value="three_times_daily">Three times daily</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>

                <fieldset className="schedule-times-field">
                  <legend>Reminder times</legend>
                  <div className="schedule-time-inputs">
                    {form.scheduled_times.map((scheduledTime, index) => (
                      <div className="schedule-time-input" key={index}>
                        <input
                          aria-label={`Dose time ${index + 1}`}
                          type="time"
                          required
                          value={scheduledTime}
                          onChange={(event) =>
                            handleTimeChange(index, event.target.value)
                          }
                        />
                        {form.frequency === 'custom' &&
                          form.scheduled_times.length > 1 && (
                            <button
                              className="schedule-remove-time"
                              type="button"
                              aria-label={`Remove dose time ${index + 1}`}
                              onClick={() => removeScheduledTime(index)}
                            >
                              <X size={15} />
                            </button>
                          )}
                      </div>
                    ))}
                  </div>
                  {form.frequency === 'custom' && (
                    <button
                      className="text-button schedule-add-time"
                      type="button"
                      disabled={!nextAvailableTime(form.scheduled_times)}
                      onClick={addScheduledTime}
                    >
                      <Plus size={14} /> Add time
                    </button>
                  )}
                </fieldset>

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
                  End date <span className="schedule-optional">(optional)</span>
                  <input
                    name="end_date"
                    type="date"
                    min={form.start_date || undefined}
                    value={form.end_date}
                    onChange={handleFieldChange}
                  />
                </label>

                <fieldset className="schedule-repeat-field">
                  <legend>Repeat pattern</legend>
                  <div className="schedule-repeat-options">
                    <label>
                      <input
                        type="radio"
                        name="repeat_type"
                        value="daily"
                        checked={form.repeat_type === 'daily'}
                        onChange={handleFieldChange}
                      />
                      Daily
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="repeat_type"
                        value="selected_days"
                        checked={form.repeat_type === 'selected_days'}
                        onChange={handleFieldChange}
                      />
                      Selected days
                    </label>
                  </div>
                  {form.repeat_type === 'selected_days' && (
                    <div className="schedule-weekdays">
                      {WEEKDAYS.map(([day, label]) => (
                        <label key={day}>
                          <input
                            type="checkbox"
                            checked={form.repeat_days.includes(day)}
                            onChange={() => toggleRepeatDay(day)}
                          />
                          {label.slice(0, 3)}
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>

                <label>
                  Food instructions <span className="schedule-optional">(optional)</span>
                  <input
                    name="food_instructions"
                    maxLength={300}
                    placeholder="e.g. After breakfast"
                    value={form.food_instructions}
                    onChange={handleFieldChange}
                  />
                </label>

                <label className="schedule-active-toggle">
                  <input
                    name="is_active"
                    type="checkbox"
                    checked={form.is_active}
                    onChange={handleFieldChange}
                  />
                  Active schedule
                </label>
              </div>

              {selectedMedicine && (
                <aside className="schedule-medicine-summary">
                  <strong>{selectedMedicine.medicine_name}</strong>
                  <span>
                    {selectedMedicine.medicine_type} · {selectedMedicine.dosage}
                  </span>
                  {selectedMedicine.instructions && (
                    <p>{selectedMedicine.instructions}</p>
                  )}
                </aside>
              )}

              <div className="schedule-form-actions">
                <button
                  className="button button-small"
                  type="submit"
                  disabled={isSaving || !hasValidMedicineSelection}
                >
                  {isSaving
                    ? 'Saving…'
                    : editingSchedule
                      ? 'Save changes'
                      : 'Create schedule'}
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={resetForm}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </form>
      )}

      <section className="schedule-list-section">
        <div className="schedule-section-heading">
          <div>
            <h3>Your schedules</h3>
            <p>Review and update your saved medication routines.</p>
          </div>
        </div>
        {isLoading ? (
          <p className="schedule-empty-message">Loading your schedules…</p>
        ) : schedules.length === 0 ? (
          <p className="schedule-empty-message">
            No medication schedules yet. Add one to plan your doses.
          </p>
        ) : (
          <ul className="schedule-list">
            {schedules.map((schedule) => {
              const medicine = medicines.find(
                (item) => item.id === schedule.medicine_id,
              )
              const medicineIsActive = Boolean(medicine?.is_active)
              const scheduleIsEffectivelyActive =
                schedule.is_active && medicineIsActive
              return (
                <li className="schedule-card" key={schedule.id}>
                  <div className="schedule-card-heading">
                    <div>
                      <h4>{medicine?.medicine_name || 'Medicine'}</h4>
                      <p>
                        {schedule.dosage_per_dose} ·{' '}
                        {schedule.frequency.replaceAll('_', ' ')}
                      </p>
                    </div>
                    <span
                      className={`schedule-status${scheduleIsEffectivelyActive ? ' schedule-status-active' : ''}`}
                    >
                      {!medicineIsActive
                        ? 'Medicine inactive'
                        : schedule.is_active
                          ? 'Active'
                          : 'Inactive'}
                    </span>
                  </div>
                  <dl className="schedule-details">
                    <div>
                      <dt>Times</dt>
                      <dd>
                        {schedule.scheduled_times
                          .map(formatTime)
                          .join(', ')}
                      </dd>
                    </div>
                    <div>
                      <dt>Repeats</dt>
                      <dd>
                        {schedule.repeat_type === 'daily'
                          ? 'Every day'
                          : schedule.repeat_days
                              .map((day) => day.slice(0, 3))
                              .join(', ')}
                      </dd>
                    </div>
                    <div>
                      <dt>Dates</dt>
                      <dd>
                        {formatDate(schedule.start_date)}
                        {schedule.end_date
                          ? ` – ${formatDate(schedule.end_date)}`
                          : ' – Ongoing'}
                      </dd>
                    </div>
                    {schedule.food_instructions && (
                      <div>
                        <dt>Food</dt>
                        <dd>{schedule.food_instructions}</dd>
                      </div>
                    )}
                  </dl>
                  <div className="schedule-card-actions">
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => startEditing(schedule)}
                    >
                      <Pencil size={14} /> Edit
                    </button>
                    <button
                      className="text-button schedule-toggle-button"
                      type="button"
                      disabled={
                        busyScheduleId === schedule.id ||
                        (!schedule.is_active && !medicineIsActive)
                      }
                      onClick={() => toggleScheduleStatus(schedule)}
                    >
                      {busyScheduleId === schedule.id
                        ? 'Updating…'
                        : !schedule.is_active && !medicineIsActive
                          ? 'Medicine inactive'
                          : schedule.is_active
                            ? 'Deactivate'
                            : 'Activate'}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </Panel>
  )
}

export default PatientMedicationSchedules
