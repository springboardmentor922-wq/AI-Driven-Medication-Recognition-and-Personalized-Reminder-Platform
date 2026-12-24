import React, { useState, useEffect, useMemo } from 'react'
import api from '../services/api'
import { sound } from '../utils/sound'
import { buildGoogleCalendarUrl, downloadICalendar } from '../utils/calendar'
import { 
  Calendar, Clock, Plus, Trash2, Edit3, CheckCircle2, AlertCircle, 
  Sun, Sunset, Moon, Sparkles, Filter, ChevronRight, X, ToggleLeft, ToggleRight,
  ExternalLink
} from 'lucide-react'

const PERIOD_COLORS = {
  Morning: {
    bg: 'from-amber-500/10 to-orange-500/5',
    border: 'border-amber-200/80',
    icon: Sun,
    badge: 'bg-amber-100 text-amber-800',
    time: 'text-amber-700',
    headerIcon: '🌅',
  },
  Afternoon: {
    bg: 'from-blue-500/10 to-indigo-500/5',
    border: 'border-blue-200/80',
    icon: Sun,
    badge: 'bg-blue-100 text-blue-800',
    time: 'text-blue-700',
    headerIcon: '☀️',
  },
  Evening: {
    bg: 'from-purple-500/10 to-pink-500/5',
    border: 'border-purple-200/80',
    icon: Sunset,
    badge: 'bg-purple-100 text-purple-800',
    time: 'text-purple-700',
    headerIcon: '🌇',
  },
  Night: {
    bg: 'from-indigo-900/10 to-slate-900/5',
    border: 'border-indigo-200/80',
    icon: Moon,
    badge: 'bg-indigo-100 text-indigo-900',
    time: 'text-indigo-800',
    headerIcon: '🌙',
  },
}

export default function DosageSchedulesModule({
  medicines,
  onRefresh,
  showToast,
}) {
  const [schedules, setSchedules] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedPeriod, setSelectedPeriod] = useState('all')

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingSchedule, setEditingSchedule] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Schedule Form
  const [form, setForm] = useState({
    medicine_id: '',
    time_str: '08:00',
    dosage: '',
    frequency: 'Daily',
    start_date: new Date().toISOString().split('T')[0],
    end_date: '',
    repeat_days: 'Daily',
    label: '',
  })

  const loadSchedules = async () => {
    setLoading(true)
    try {
      const res = await api.get('/medicines/schedules/all?is_active_only=false')
      setSchedules(res.data)
    } catch (err) {
      console.error('Failed to load schedules:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSchedules()
  }, [])

  // Group schedules by time period
  const groupedSchedules = useMemo(() => {
    const groups = {
      Morning: [],
      Afternoon: [],
      Evening: [],
      Night: [],
    }

    schedules.forEach((s) => {
      const p = s.time_period || 'Morning'
      if (groups[p]) {
        groups[p].push(s)
      } else {
        groups['Morning'].push(s)
      }
    })

    return groups
  }, [schedules])

  const openAdd = () => {
    const firstMed = medicines.find((m) => m.is_active) || medicines[0]
    setForm({
      medicine_id: firstMed ? firstMed.id : '',
      time_str: '08:00',
      dosage: firstMed ? firstMed.dosage : '1 tablet',
      frequency: 'Daily',
      start_date: new Date().toISOString().split('T')[0],
      end_date: '',
      repeat_days: 'Daily',
      label: 'Morning Dose',
    })
    setIsAddOpen(true)
  }

  const openEdit = (sched) => {
    setEditingSchedule(sched)
    setForm({
      medicine_id: sched.medicine_id,
      time_str: sched.time_str,
      dosage: sched.dosage || '',
      frequency: sched.frequency || 'Daily',
      start_date: sched.start_date || '',
      end_date: sched.end_date || '',
      repeat_days: sched.repeat_days || 'Daily',
      label: sched.label || '',
      is_active: sched.is_active,
    })
    setIsEditOpen(true)
  }

  const handleMedicineSelect = (medId) => {
    const med = medicines.find((m) => m.id === parseInt(medId, 10))
    setForm({
      ...form,
      medicine_id: medId,
      dosage: med ? med.dosage : form.dosage,
      frequency: med ? med.frequency : form.frequency,
    })
  }

  const handleSaveAdd = async (e) => {
    e.preventDefault()
    if (!form.medicine_id) {
      showToast('Please select a medicine.')
      return
    }
    setSubmitting(true)
    try {
      await api.post('/medicines/schedules', form)
      sound.playSuccessChime()
      showToast('✓ Added new dosage schedule!')
      setIsAddOpen(false)
      loadSchedules()
      onRefresh()
    } catch (err) {
      console.error('Failed to add schedule:', err)
      showToast('Error saving schedule.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editingSchedule) return
    setSubmitting(true)
    try {
      await api.put(`/medicines/schedules/${editingSchedule.id}`, form)
      sound.playSuccessChime()
      showToast('✓ Schedule updated!')
      setIsEditOpen(false)
      loadSchedules()
      onRefresh()
    } catch (err) {
      showToast('Error updating schedule.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleActive = async (sched) => {
    try {
      await api.put(`/medicines/schedules/${sched.id}`, { is_active: !sched.is_active })
      sound.playSuccessChime()
      showToast(`Schedule ${!sched.is_active ? 'activated' : 'paused'}.`)
      loadSchedules()
      onRefresh()
    } catch (err) {
      showToast('Failed to toggle schedule.')
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this dosage schedule?')) return
    try {
      await api.delete(`/medicines/schedules/${id}`)
      showToast('Schedule removed.')
      loadSchedules()
      onRefresh()
    } catch (err) {
      showToast('Failed to delete schedule.')
    }
  }

  const activePeriods = selectedPeriod === 'all' 
    ? ['Morning', 'Afternoon', 'Evening', 'Night']
    : [selectedPeriod]

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-teal-700 via-emerald-700 to-[#0B1437] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/10 text-emerald-200 text-[11px] font-semibold mb-2 backdrop-blur-md border border-white/15">
              <Calendar className="w-3.5 h-3.5 text-emerald-300" />
              <span>Milestone 2 • Step 2: Dosage Scheduling Module</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Medication Schedules</h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-xl">
              Configure precise dose quantities, timings, frequencies, and repeat patterns categorized by Morning (8:00 AM), Afternoon (2:00 PM), and Night (9:00 PM) intervals.
            </p>
          </div>
          <div className="flex items-center space-x-2.5 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                downloadICalendar(schedules, 'Patient')
                showToast && showToast('✓ Exported schedule (.ics) for Google Calendar!')
              }}
              className="flex items-center space-x-1.5 px-3.5 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs backdrop-blur-sm border border-white/20 transition-all hover:scale-105"
              title="Export all medication schedules as an iCal (.ics) file for Google Calendar"
            >
              <Calendar className="w-4 h-4 text-emerald-300" />
              <span>Sync Google Calendar (.ics)</span>
            </button>
            <button
              onClick={openAdd}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-2xl bg-white hover:bg-emerald-50 text-emerald-800 font-extrabold text-xs shadow-lg shadow-black/10 transition-all hover:scale-105 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Configure Schedule</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-xs flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center space-x-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Time Period:</span>
          {['all', 'Morning', 'Afternoon', 'Evening', 'Night'].map((period) => (
            <button
              key={period}
              onClick={() => setSelectedPeriod(period)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                selectedPeriod === period
                  ? 'bg-[#0B1437] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {period === 'all' ? `All (${schedules.length})` : `${period} (${groupedSchedules[period]?.length || 0})`}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-400 font-medium">
          Active: <strong className="text-emerald-600">{schedules.filter((s) => s.is_active).length}</strong> / {schedules.length}
        </div>
      </div>

      {/* Categorized Time Period Sections */}
      <div className="space-y-6">
        {activePeriods.map((periodKey) => {
          const list = groupedSchedules[periodKey] || []
          const meta = PERIOD_COLORS[periodKey] || PERIOD_COLORS.Morning
          const IconComp = meta.icon

          return (
            <div key={periodKey} className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
              {/* Period Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2.5">
                  <span className="text-2xl">{meta.headerIcon}</span>
                  <div>
                    <h3 className="text-base font-extrabold text-[#0B1437] flex items-center space-x-2">
                      <span>{periodKey} Schedule</span>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${meta.badge}`}>
                        {periodKey === 'Morning' && 'Typical 8:00 AM'}
                        {periodKey === 'Afternoon' && 'Typical 2:00 PM'}
                        {periodKey === 'Evening' && 'Typical 6:00 PM'}
                        {periodKey === 'Night' && 'Typical 9:00 PM'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {list.length} scheduled dose{list.length !== 1 ? 's' : ''} configured
                    </p>
                  </div>
                </div>
                <button
                  onClick={openAdd}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add {periodKey} Dose</span>
                </button>
              </div>

              {/* Schedules in Period */}
              {list.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  No {periodKey.toLowerCase()} medication schedules configured yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {list.map((s) => (
                    <div
                      key={s.id}
                      className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                        !s.is_active
                          ? 'bg-slate-50/70 border-slate-200 opacity-60'
                          : `bg-gradient-to-br ${meta.bg} ${meta.border} shadow-xs`
                      }`}
                    >
                      <div>
                        {/* Time & Active Toggle */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <Clock className={`w-4 h-4 ${meta.time}`} />
                            <span className="text-lg font-extrabold font-mono text-slate-800">
                              {s.time_str}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white/80 border border-slate-200 text-slate-600">
                              {s.label || `${periodKey} Dose`}
                            </span>
                          </div>
                          <button
                            onClick={() => handleToggleActive(s)}
                            className="text-slate-400 hover:text-slate-600"
                            title={s.is_active ? 'Click to Pause' : 'Click to Activate'}
                          >
                            {s.is_active ? (
                              <span className="text-xs font-bold text-emerald-600 flex items-center space-x-1">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                <span>Active</span>
                              </span>
                            ) : (
                              <span className="text-xs font-bold text-slate-400">Paused</span>
                            )}
                          </button>
                        </div>

                        {/* Medicine Info */}
                        <div className="mt-3">
                          <h4 className="text-sm font-bold text-slate-800 flex items-center space-x-1">
                            <span>💊 {s.medicine_name}</span>
                          </h4>
                          <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">Dose: {s.dosage}</span>
                            <span>•</span>
                            <span>{s.form || 'Tablet'}</span>
                            {s.health_condition && (
                              <>
                                <span>•</span>
                                <span className="italic">{s.health_condition}</span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Repeat & Dates */}
                        <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[10px] text-slate-500">
                          <span>Repeat: <strong className="text-slate-700">{s.repeat_days || 'Daily'}</strong></span>
                          <span>{s.start_date ? `From ${s.start_date}` : 'Ongoing'}</span>
                        </div>
                      </div>

                      {/* Schedule Actions & Google Calendar 1-Click Sync */}
                      <div className="mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-between gap-1 flex-wrap">
                        <a
                          href={buildGoogleCalendarUrl({
                            medicineName: s.medicine_name,
                            dosage: s.dosage,
                            timeStr: s.time_str,
                            repeatDays: s.repeat_days,
                            instructions: s.instructions,
                            mealRelation: s.meal_relation,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-white/90 hover:bg-white text-emerald-800 border border-emerald-300 text-[10px] font-bold shadow-2xs hover:shadow-xs transition-all hover:scale-105"
                          title="Add recurring reminder event directly into Google Calendar with automated push notification alerts"
                        >
                          <span>📅 Add to Google Calendar</span>
                          <ExternalLink className="w-2.5 h-2.5 text-emerald-600" />
                        </a>

                        <div className="flex items-center space-x-1">
                          <button
                            onClick={() => openEdit(s)}
                            className="p-1.5 rounded-lg hover:bg-white text-slate-500 hover:text-blue-600 transition-colors"
                            title="Edit Schedule"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(s.id)}
                            className="p-1.5 rounded-lg hover:bg-white text-slate-500 hover:text-rose-600 transition-colors"
                            title="Delete Schedule"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* ========================================================= */}
      {/* MODAL: ADD / EDIT SCHEDULE                                */}
      {/* ========================================================= */}
      {(isAddOpen || isEditOpen) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-100 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                  {isAddOpen ? 'Step 2: Add Dosage Timing' : 'Edit Schedule'}
                </span>
                <h3 className="text-xl font-extrabold text-[#0B1437]">
                  {isAddOpen ? 'Configure Dosage Schedule' : 'Update Dosage Schedule'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setIsAddOpen(false)
                  setIsEditOpen(false)
                }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={isAddOpen ? handleSaveAdd : handleSaveEdit} className="space-y-4 pt-4">
              {/* Medicine Select */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Select Medicine *</label>
                <select
                  required
                  value={form.medicine_id}
                  disabled={isEditOpen}
                  onChange={(e) => handleMedicineSelect(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                >
                  <option value="">-- Choose Medicine from Cabinet --</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.dosage}) {m.health_condition ? `- ${m.health_condition}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Time Picker */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exact Dose Time *</label>
                  <input
                    type="time"
                    required
                    value={form.time_str}
                    onChange={(e) => setForm({ ...form, time_str: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold"
                  />
                  <div className="mt-1 flex items-center space-x-1">
                    {['08:00', '14:00', '21:00'].map((quickT) => (
                      <button
                        key={quickT}
                        type="button"
                        onClick={() => setForm({ ...form, time_str: quickT })}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 font-mono text-slate-600"
                      >
                        {quickT}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dosage per dose */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Dosage Per Dose</label>
                  <input
                    type="text"
                    value={form.dosage}
                    onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                    placeholder="e.g. 500 mg, 1 Tablet"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Frequency */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Frequency</label>
                  <select
                    value={form.frequency}
                    onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    <option value="Daily">Daily</option>
                    <option value="Twice daily">Twice daily</option>
                    <option value="Three times daily">Three times daily</option>
                    <option value="Every other day">Every other day</option>
                  </select>
                </div>

                {/* Repeat Days */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Repeat Days</label>
                  <select
                    value={form.repeat_days}
                    onChange={(e) => setForm({ ...form, repeat_days: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    <option value="Daily">Daily (7 days)</option>
                    <option value="Weekdays">Weekdays (Mon-Fri)</option>
                    <option value="Weekends">Weekends (Sat-Sun)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Start Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Schedule Start Date</label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>

                {/* End Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Schedule End Date</label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              {/* Label */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Custom Label (Optional)</label>
                <input
                  type="text"
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="e.g. Breakfast Dose, Bedtime Dose"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end space-x-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddOpen(false)
                    setIsEditOpen(false)
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-500/20"
                >
                  {submitting ? 'Saving...' : isAddOpen ? 'Save Schedule' : 'Update Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
