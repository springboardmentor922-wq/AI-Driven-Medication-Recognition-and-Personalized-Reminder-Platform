import React, { useState, useEffect } from 'react'
import { sound } from '../utils/sound'
import { 
  Bell, Check, X, Clock, AlertTriangle, Pill, ShieldAlert, Sparkles, 
  Volume2, HeartPulse, ChevronDown, CheckCircle2 
} from 'lucide-react'

export default function MedicineReminderModal({
  isOpen,
  reminder,
  onAction,
  onClose,
}) {
  const [snoozeMinutes, setSnoozeMinutes] = useState(15)
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (isOpen && reminder) {
      sound.playReminderAlarm()
    }
  }, [isOpen, reminder])

  if (!isOpen || !reminder) return null

  const handleTaken = async () => {
    setSubmitting(true)
    try {
      sound.playSuccessChime()
      await onAction({
        medicine_id: reminder.medicine_id,
        schedule_id: reminder.schedule_id,
        scheduled_time: reminder.scheduled_time,
        action: 'TAKEN',
        notes: notes || 'Taken on schedule',
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleMissed = async () => {
    setSubmitting(true)
    try {
      sound.playSnoozeBeep()
      await onAction({
        medicine_id: reminder.medicine_id,
        schedule_id: reminder.schedule_id,
        scheduled_time: reminder.scheduled_time,
        action: 'MISSED',
        notes: notes || 'Marked as missed',
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleSnooze = async () => {
    setSubmitting(true)
    try {
      sound.playSnoozeBeep()
      await onAction({
        medicine_id: reminder.medicine_id,
        schedule_id: reminder.schedule_id,
        scheduled_time: reminder.scheduled_time,
        action: 'SNOOZED',
        snooze_minutes: Number(snoozeMinutes),
        notes: notes || `Snoozed for ${snoozeMinutes} mins`,
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-lg w-full overflow-hidden transform transition-all animate-scale-up">
        {/* Header with Dark Deep-Blue Palette (#0B1437) */}
        <div className="bg-[#0B1437] px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center border border-amber-400/30">
              <Bell className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  Scheduled Dose Reminder
                </span>
                {reminder.is_snoozed && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300">
                    Snoozed ({reminder.snooze_count}x)
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold text-white mt-0.5">Time to take your medication!</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          {/* Medication Highlight Card */}
          <div className="bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/50 p-5 rounded-2xl border border-indigo-100/80 shadow-xs">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#5E81F4] text-white flex items-center justify-center shadow-md shadow-indigo-500/20 font-bold text-lg">
                  💊
                </div>
                <div>
                  <h4 className="text-xl font-extrabold text-slate-800 tracking-tight">
                    {reminder.medicine_name}
                  </h4>
                  <div className="flex items-center space-x-2 mt-1">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700">
                      {reminder.dosage}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {reminder.form || 'Tablet'}
                    </span>
                    {reminder.health_condition && (
                      <span className="text-xs font-medium text-slate-500">
                        • {reminder.health_condition}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Scheduled Time</span>
                <p className="text-lg font-extrabold text-[#5E81F4]">{reminder.scheduled_time}</p>
                <span className="text-[11px] font-semibold text-slate-500">{reminder.time_period || 'Dose'}</span>
              </div>
            </div>

            {/* Instructions */}
            {reminder.instructions && (
              <div className="mt-4 pt-3 border-t border-indigo-100/60 text-xs text-slate-600 flex items-start space-x-2">
                <span className="font-bold text-slate-700">Instructions:</span>
                <span className="italic">{reminder.instructions}</span>
              </div>
            )}

            {/* Inventory Status */}
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500 bg-white/80 p-2.5 rounded-xl border border-indigo-50">
              <span>Inventory Remaining:</span>
              <span className={`font-bold ${reminder.current_stock <= 5 ? 'text-amber-600' : 'text-slate-700'}`}>
                {reminder.current_stock} units {reminder.current_stock <= 5 && '⚠️ (Low Stock)'}
              </span>
            </div>
          </div>

          {/* Optional Notes Input */}
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
              Dose Response Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Taken with breakfast and warm water..."
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#5E81F4]"
            />
          </div>

          {/* Snooze Interval Picker */}
          <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
            <div className="flex items-center space-x-2 text-slate-700 font-semibold">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>Snooze duration:</span>
            </div>
            <select
              value={snoozeMinutes}
              onChange={(e) => setSnoozeMinutes(e.target.value)}
              className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg font-bold text-slate-700 focus:outline-hidden"
            >
              <option value={10}>10 Minutes</option>
              <option value={15}>15 Minutes (Default)</option>
              <option value={30}>30 Minutes</option>
              <option value={60}>1 Hour</option>
            </select>
          </div>

          {/* 3-Action Interactive Buttons (Milestone 2 core specification) */}
          <div className="grid grid-cols-3 gap-2.5 pt-2">
            {/* 1. Medicine Taken */}
            <button
              onClick={handleTaken}
              disabled={submitting}
              className="flex flex-col items-center justify-center p-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <CheckCircle2 className="w-5 h-5 mb-1" />
              <span>Medicine Taken</span>
              <span className="text-[10px] font-normal opacity-80 mt-0.5">Logs dose & stock -1</span>
            </button>

            {/* 2. Medicine Missed */}
            <button
              onClick={handleMissed}
              disabled={submitting}
              className="flex flex-col items-center justify-center p-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <AlertTriangle className="w-5 h-5 mb-1 text-rose-600" />
              <span>Medicine Missed</span>
              <span className="text-[10px] font-normal text-rose-500 mt-0.5">Logs missed dose</span>
            </button>

            {/* 3. Snooze Reminder */}
            <button
              onClick={handleSnooze}
              disabled={submitting}
              className="flex flex-col items-center justify-center p-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <Clock className="w-5 h-5 mb-1 text-amber-600" />
              <span>Snooze</span>
              <span className="text-[10px] font-normal text-amber-600 mt-0.5">Remind in {snoozeMinutes}m</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
