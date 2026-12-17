import React, { useState, useMemo } from 'react'
import api from '../services/api'
import { sound } from '../utils/sound'
import { 
  Pill, Plus, Search, Filter, AlertTriangle, RefreshCw, Edit3, Trash2, 
  Calendar, CheckCircle2, Clock, Check, X, ShieldAlert, HeartPulse, Info 
} from 'lucide-react'

const FORM_OPTIONS = ['Tablet', 'Capsule', 'Syrup', 'Drops', 'Injection', 'Inhaler']
const FREQUENCY_OPTIONS = ['Once daily', 'Twice daily', 'Three times daily', 'Every 8 hours', 'Every 12 hours', 'As needed']

export default function MyMedicinesModule({
  medicines,
  onRefresh,
  showToast,
  onOpenRefill,
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('active') // 'active', 'discontinued', 'all'
  const [conditionFilter, setConditionFilter] = useState('all')

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingMed, setEditingMed] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Add/Edit Form State
  const [form, setForm] = useState({
    name: '',
    dosage: '500 mg',
    form: 'Tablet',
    disease_category: 'General',
    health_condition: '',
    frequency: 'Once daily',
    meal_relation: 'After Meal',
    current_stock: 30,
    low_stock_threshold: 5,
    start_date: '',
    end_date: '',
    instructions: '',
    schedule_times: ['08:00'],
  })

  // Distinct conditions for filtering
  const conditions = useMemo(() => {
    const set = new Set()
    medicines.forEach((m) => {
      if (m.health_condition) set.add(m.health_condition)
      if (m.disease_category && m.disease_category !== 'General') set.add(m.disease_category)
    })
    return Array.from(set)
  }, [medicines])

  // Filtered list
  const filteredMeds = useMemo(() => {
    return medicines.filter((m) => {
      // Status filter
      if (statusFilter === 'active' && !m.is_active) return false
      if (statusFilter === 'discontinued' && m.is_active) return false

      // Search filter
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchesName = m.name?.toLowerCase().includes(q)
        const matchesCond = m.health_condition?.toLowerCase().includes(q) || m.disease_category?.toLowerCase().includes(q)
        if (!matchesName && !matchesCond) return false
      }

      // Condition filter
      if (conditionFilter !== 'all') {
        const matchesCond = m.health_condition === conditionFilter || m.disease_category === conditionFilter
        if (!matchesCond) return false
      }

      return true
    })
  }, [medicines, search, statusFilter, conditionFilter])

  const openAdd = () => {
    setForm({
      name: '',
      dosage: '500 mg',
      form: 'Tablet',
      disease_category: 'General',
      health_condition: '',
      frequency: 'Once daily',
      meal_relation: 'After Meal',
      current_stock: 30,
      low_stock_threshold: 5,
      start_date: new Date().toISOString().split('T')[0],
      end_date: '',
      instructions: '',
      schedule_times: ['08:00'],
    })
    setIsAddOpen(true)
  }

  const openEdit = (med) => {
    setEditingMed(med)
    setForm({
      name: med.name,
      dosage: med.dosage,
      form: med.form || 'Tablet',
      disease_category: med.disease_category || 'General',
      health_condition: med.health_condition || '',
      frequency: med.frequency || 'Once daily',
      meal_relation: med.meal_relation || 'After Meal',
      current_stock: med.current_stock,
      low_stock_threshold: med.low_stock_threshold || 5,
      start_date: med.start_date || '',
      end_date: med.end_date || '',
      instructions: med.instructions || '',
      schedule_times: med.schedules?.map((s) => s.time_str) || ['08:00'],
      is_active: med.is_active,
    })
    setIsEditOpen(true)
  }

  const handleSaveAdd = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await api.post('/medicines', form)
      sound.playSuccessChime()
      showToast(`✓ Added "${form.name}" to your medicines!`)
      setIsAddOpen(false)
      onRefresh()
    } catch (err) {
      console.error('Failed to create medicine:', err)
      showToast('Error saving medicine.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editingMed) return
    setSubmitting(true)
    try {
      await api.put(`/medicines/${editingMed.id}`, form)
      sound.playSuccessChime()
      showToast(`✓ Updated "${form.name}" details!`)
      setIsEditOpen(false)
      onRefresh()
    } catch (err) {
      console.error('Failed to update medicine:', err)
      showToast('Error updating medicine.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (med) => {
    if (!window.confirm(`Are you sure you want to discontinue ${med.name}?`)) return
    try {
      await api.delete(`/medicines/${med.id}`)
      showToast(`✓ Discontinued ${med.name}.`)
      onRefresh()
    } catch (err) {
      showToast('Failed to discontinue medicine.')
    }
  }

  const handleReactivate = async (med) => {
    try {
      await api.put(`/medicines/${med.id}`, { is_active: true })
      sound.playSuccessChime()
      showToast(`✓ Reactivated ${med.name}!`)
      onRefresh()
    } catch (err) {
      showToast('Failed to reactivate medicine.')
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Action */}
      <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-[#0B1437] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/10 text-blue-200 text-[11px] font-semibold mb-2 backdrop-blur-md border border-white/15">
              <Pill className="w-3.5 h-3.5 text-blue-300" />
              <span>Milestone 2 • Step 1: Medicine Management Module</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">My Medicines Cabinet</h2>
            <p className="text-xs sm:text-sm text-blue-100/90 mt-1 max-w-xl">
              Add, view, edit, search, and manage your complete prescription inventory, dosages, healthcare instructions, and active/discontinued medications.
            </p>
          </div>
          <button
            onClick={openAdd}
            className="flex items-center space-x-2 px-5 py-2.5 rounded-2xl bg-white hover:bg-blue-50 text-blue-700 font-extrabold text-xs shadow-lg shadow-black/10 transition-all hover:scale-105 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Medicine</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by medicine name or condition (e.g. Metformin, Diabetes)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter */}
          <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-2xl border border-slate-200">
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === 'active' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Active ({medicines.filter((m) => m.is_active).length})
            </button>
            <button
              onClick={() => setStatusFilter('discontinued')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === 'discontinued' ? 'bg-white text-rose-600 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Discontinued ({medicines.filter((m) => !m.is_active).length})
            </button>
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === 'all' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              All ({medicines.length})
            </button>
          </div>
        </div>

        {/* Condition Filter Chips */}
        {conditions.length > 0 && (
          <div className="flex items-center space-x-2 overflow-x-auto pt-1 pb-1">
            <span className="text-xs font-semibold text-slate-400 shrink-0">Condition:</span>
            <button
              onClick={() => setConditionFilter('all')}
              className={`px-2.5 py-1 rounded-xl text-xs font-semibold shrink-0 transition-all ${
                conditionFilter === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Conditions
            </button>
            {conditions.map((cond) => (
              <button
                key={cond}
                onClick={() => setConditionFilter(cond)}
                className={`px-2.5 py-1 rounded-xl text-xs font-semibold shrink-0 transition-all ${
                  conditionFilter === cond
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cond}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Medicines Grid */}
      {filteredMeds.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 shadow-xs">
          <div className="w-16 h-16 rounded-3xl bg-blue-50 text-blue-500 flex items-center justify-center mx-auto mb-3">
            <Pill className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-800">No medicines found</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            {search || conditionFilter !== 'all' || statusFilter !== 'active'
              ? 'No medicines match your active search or filter criteria.'
              : 'You have not added any medicines yet. Click "Add New Medicine" to get started.'}
          </p>
          <button
            onClick={openAdd}
            className="mt-4 px-4 py-2 rounded-2xl bg-blue-600 text-white text-xs font-bold shadow-md shadow-blue-500/20"
          >
            + Add First Medicine
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMeds.map((med) => {
            const isLow = med.current_stock <= (med.low_stock_threshold || 5)
            return (
              <div
                key={med.id}
                className={`bg-white rounded-3xl p-5 border transition-all hover:shadow-md flex flex-col justify-between ${
                  !med.is_active
                    ? 'border-slate-200 opacity-60 bg-slate-50/50'
                    : isLow
                    ? 'border-amber-200/80 shadow-xs'
                    : 'border-slate-200/80 shadow-xs'
                }`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-3">
                      <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-base shadow-xs ${
                        !med.is_active
                          ? 'bg-slate-200 text-slate-500'
                          : isLow
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}>
                        {med.form === 'Capsule' ? '💊' : med.form === 'Syrup' ? '🧪' : med.form === 'Inhaler' ? '💨' : '💊'}
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-slate-800 tracking-tight flex items-center space-x-1.5">
                          <span>{med.name}</span>
                          {!med.is_active && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                              Discontinued
                            </span>
                          )}
                        </h4>
                        <div className="flex items-center space-x-1.5 text-xs text-slate-500 mt-0.5">
                          <span className="font-semibold text-blue-600">{med.dosage}</span>
                          <span>•</span>
                          <span>{med.form || 'Tablet'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Stock Badge */}
                    <div className="text-right">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${
                        isLow
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {med.current_stock} in stock
                      </span>
                      {isLow && (
                        <div className="text-[9px] font-bold text-amber-600 mt-0.5">Low Stock Warning!</div>
                      )}
                    </div>
                  </div>

                  {/* Badges / Metadata */}
                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {med.health_condition && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                        🩺 {med.health_condition}
                      </span>
                    )}
                    {med.disease_category && med.disease_category !== 'General' && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-teal-50 text-teal-700 border border-teal-100">
                        {med.disease_category}
                      </span>
                    )}
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                      ⏰ {med.frequency}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                      🍽️ {med.meal_relation}
                    </span>
                  </div>

                  {/* Dates & Instructions */}
                  {(med.start_date || med.end_date) && (
                    <div className="mt-3 text-[11px] text-slate-500 flex items-center space-x-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>Duration: {med.start_date || 'Start'} to {med.end_date || 'Ongoing'}</span>
                    </div>
                  )}

                  {med.instructions && (
                    <p className="mt-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100 italic">
                      "{med.instructions}"
                    </p>
                  )}

                  {/* Schedules Attached */}
                  {med.schedules && med.schedules.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Dose Times:</span>
                      <div className="flex items-center space-x-1">
                        {med.schedules.map((s) => (
                          <span
                            key={s.id}
                            className={`font-mono px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                              s.is_active ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-400 line-through'
                            }`}
                          >
                            {s.time_str}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-1.5">
                    {med.is_active ? (
                      <>
                        <button
                          onClick={() => openEdit(med)}
                          className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-600 transition-colors"
                          title="Edit Medicine"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(med)}
                          className="p-1.5 rounded-xl hover:bg-rose-50 text-rose-500 transition-colors"
                          title="Discontinue Medicine"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => handleReactivate(med)}
                        className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition-colors"
                      >
                        Reactivate
                      </button>
                    )}
                  </div>

                  {med.is_active && (
                    <button
                      onClick={() => onOpenRefill(med)}
                      className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition-all"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Refill (+30)</span>
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ADD / EDIT MEDICINE (FULL MILESTONE 2 FIELDS)       */}
      {/* ========================================================= */}
      {(isAddOpen || isEditOpen) && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-100 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                  {isAddOpen ? 'Add New Prescription' : 'Edit Medication Details'}
                </span>
                <h3 className="text-xl font-extrabold text-[#0B1437]">
                  {isAddOpen ? 'Add Medication to Cabinet' : `Edit: ${editingMed?.name}`}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Medicine Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Metformin, Amlodipine"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Dosage */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Prescribed Dosage *</label>
                  <input
                    type="text"
                    required
                    value={form.dosage}
                    onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                    placeholder="e.g. 500 mg, 10 ml, 2 puffs"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Form */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Medicine Form</label>
                  <select
                    value={form.form}
                    onChange={(e) => setForm({ ...form, form: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    {FORM_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                {/* Total Quantity */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Total Quantity (Stock)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.current_stock}
                    onChange={(e) => setForm({ ...form, current_stock: parseInt(e.target.value, 10) || 0 })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>

                {/* Low Stock Threshold */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Low Stock Alert At</label>
                  <input
                    type="number"
                    min="1"
                    value={form.low_stock_threshold}
                    onChange={(e) => setForm({ ...form, low_stock_threshold: parseInt(e.target.value, 10) || 5 })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Health Condition */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Health Condition (Related)</label>
                  <input
                    type="text"
                    value={form.health_condition}
                    onChange={(e) => setForm({ ...form, health_condition: e.target.value })}
                    placeholder="e.g. Type 2 Diabetes, Hypertension"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Frequency */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Prescribed Frequency</label>
                  <select
                    value={form.frequency}
                    onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    {FREQUENCY_OPTIONS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Start Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>

                {/* End Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">End Date (If applicable)</label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              {/* Meal Relation */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Meal Relation</label>
                <div className="grid grid-cols-3 gap-2">
                  {['After Meal', 'Before Meal', 'With Food'].map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => setForm({ ...form, meal_relation: rel })}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                        form.meal_relation === rel
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {rel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Instructions */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Healthcare Professional Instructions
                </label>
                <textarea
                  rows="2"
                  value={form.instructions}
                  onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                  placeholder="e.g. Take with a full glass of water. Do not crush tablet."
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Submit Buttons */}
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
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20"
                >
                  {submitting ? 'Saving...' : isAddOpen ? 'Save Medicine' : 'Update Medicine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
