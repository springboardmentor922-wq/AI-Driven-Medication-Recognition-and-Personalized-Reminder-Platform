import React, { useState } from 'react'
import api from '../services/api'
import { Users, Plus, Trash2, Check, UserPlus } from 'lucide-react'

export function FamilySwitcherBar({
  familyMembers = [],
  activeFamilyId,
  onSelectFamily,
  onOpenAddFamily,
}) {
  if (!familyMembers || familyMembers.length === 0) return null

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-2.5 shadow-xs flex items-center justify-between flex-wrap gap-2">
      <div className="flex items-center space-x-2 flex-wrap gap-y-1.5">
        <span className="text-[11px] font-bold text-slate-500 flex items-center space-x-1 mr-1">
          <Users className="w-3.5 h-3.5 text-blue-600" />
          <span>Household Profile:</span>
        </span>
        {familyMembers.map((m) => {
          const isSelected = Number(activeFamilyId) === m.id || (!activeFamilyId && m.is_primary)
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectFamily(m)}
              className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all border ${
                isSelected
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              {m.full_name} ({m.relationship_label})
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={onOpenAddFamily}
        className="flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold border border-emerald-200"
      >
        <UserPlus className="w-3.5 h-3.5" />
        <span>+ Add Family Member</span>
      </button>
    </div>
  )
}

export default function FamilyProfilesPanel({
  familyMembers = [],
  activeFamilyId,
  onSelectFamily,
  onRefreshFamily,
  showToast,
}) {
  const [showAdd, setShowAdd] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    full_name: '',
    relationship_label: 'Mother',
    date_of_birth: '',
    blood_group: 'O+',
    emergency_contact: '',
    allergies_or_notes: '',
  })

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.full_name.trim()) return
    setSaving(true)
    try {
      const res = await api.post('/profiles/family', form)
      setForm({
        full_name: '',
        relationship_label: 'Mother',
        date_of_birth: '',
        blood_group: 'O+',
        emergency_contact: '',
        allergies_or_notes: '',
      })
      setShowAdd(false)
      showToast && showToast(`✓ Added family profile for ${res.data.full_name}`)
      await onRefreshFamily()
      onSelectFamily(res.data)
    } catch (err) {
      showToast && showToast(err.response?.data?.detail || 'Failed to add family member.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (member) => {
    if (member.is_primary) return
    try {
      await api.delete(`/profiles/family/${member.id}`)
      showToast && showToast(`Removed family profile '${member.full_name}'.`)
      const primary = familyMembers.find((m) => m.is_primary)
      if (Number(activeFamilyId) === member.id && primary) {
        onSelectFamily(primary)
      }
      onRefreshFamily()
    } catch (err) {
      showToast && showToast(err.response?.data?.detail || 'Failed to remove family profile.')
    }
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
            <Users className="w-4 h-4 text-blue-600" />
            <span>Family Patient Profiles (Household Medication Management)</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Manage separate medication cabinets, schedules, and refill forecasts for parents, children, or spouse
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAdd ? 'Cancel' : 'Add Family Member'}</span>
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="e.g. Lakshmi Devi"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Relationship *</label>
              <select
                value={form.relationship_label}
                onChange={(e) => setForm({ ...form, relationship_label: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                <option value="Mother">Mother</option>
                <option value="Father">Father</option>
                <option value="Spouse">Spouse</option>
                <option value="Child">Child</option>
                <option value="Grandparent">Grandparent</option>
                <option value="Family">Other Family</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
              <input
                type="text"
                value={form.blood_group}
                onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                placeholder="e.g. B+"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Emergency Contact</label>
              <input
                type="text"
                value={form.emergency_contact}
                onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
                placeholder="+91 9876543210"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Allergies / Notes</label>
              <input
                type="text"
                value={form.allergies_or_notes}
                onChange={(e) => setForm({ ...form, allergies_or_notes: e.target.value })}
                placeholder="e.g. Penicillin allergy"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
            >
              {saving ? 'Creating...' : 'Save Family Profile'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {familyMembers.map((m) => {
          const isSelected = Number(activeFamilyId) === m.id || (!activeFamilyId && m.is_primary)
          return (
            <div
              key={m.id}
              className={`p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 ${
                isSelected
                  ? 'bg-blue-50/70 border-blue-400 shadow-xs'
                  : 'bg-slate-50/80 border-slate-200/80'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{m.full_name}</div>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                      {m.relationship_label}
                      {m.is_primary ? ' • Primary' : ''}
                    </span>
                  </div>
                  {m.blood_group && (
                    <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 text-[10px] font-extrabold">
                      {m.blood_group}
                    </span>
                  )}
                </div>
                {m.allergies_or_notes && (
                  <p className="text-[11px] text-slate-500 pt-1">{m.allergies_or_notes}</p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
                <button
                  type="button"
                  onClick={() => onSelectFamily(m)}
                  className={`flex items-center space-x-1 text-[11px] font-bold ${
                    isSelected ? 'text-blue-700' : 'text-slate-600 hover:text-blue-700'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSelected ? 'Active Profile' : 'Switch to Profile'}</span>
                </button>
                {!m.is_primary && (
                  <button
                    type="button"
                    onClick={() => handleDelete(m)}
                    className="flex items-center space-x-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
