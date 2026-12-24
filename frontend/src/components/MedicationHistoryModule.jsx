import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { 
  History, Calendar, CheckCircle2, AlertTriangle, Clock, Filter, 
  ArrowRight, ShieldCheck, Check, Sparkles, TrendingUp, BarChart2 
} from 'lucide-react'

export default function MedicationHistoryModule({ showToast }) {
  const [interval, setInterval] = useState('daily') // 'daily', 'weekly', 'monthly'
  const [actionFilter, setActionFilter] = useState('all') // 'all', 'TAKEN', 'MISSED', 'SNOOZED'
  const [historyData, setHistoryData] = useState(null)
  const [loading, setLoading] = useState(false)

  const loadHistory = async (intVal = interval, actVal = actionFilter) => {
    setLoading(true)
    try {
      let url = `/medicines/history?interval=${intVal}`
      if (actVal && actVal !== 'all') {
        url += `&action_filter=${actVal}`
      }
      const res = await api.get(url)
      setHistoryData(res.data)
    } catch (err) {
      console.error('Failed to load history:', err)
      showToast && showToast('Failed to load medication history.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadHistory(interval, actionFilter)
  }, [interval, actionFilter])

  const adherence = historyData?.adherence_percentage ?? 100
  const total = historyData?.total_doses ?? 0
  const taken = historyData?.taken_doses ?? 0
  const missed = historyData?.missed_doses ?? 0
  const snoozed = historyData?.snoozed_doses ?? 0
  const items = historyData?.items ?? []

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-purple-800 via-indigo-900 to-[#0B1437] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/10 text-purple-200 text-[11px] font-semibold mb-2 backdrop-blur-md border border-white/15">
              <History className="w-3.5 h-3.5 text-purple-300" />
              <span>Milestone 2 • Step 5: Medication History Tracking Module</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Medication Intake History</h2>
            <p className="text-xs sm:text-sm text-purple-100/90 mt-1 max-w-xl">
              Track dose records, response timestamps, taken and missed medications, and review historical adherence trends across Daily, Weekly, and Monthly intervals.
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-xs text-purple-200">Date Range:</span>
            <span className="px-3 py-1.5 rounded-xl bg-white/10 text-white font-mono text-xs font-bold border border-white/15">
              {historyData?.start_date} to {historyData?.end_date}
            </span>
          </div>
        </div>
      </div>

      {/* Adherence & Metrics Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Adherence Percentage Card */}
        <div className="sm:col-span-2 lg:col-span-1 rounded-3xl p-5 bg-gradient-to-br from-indigo-600 to-blue-700 text-white shadow-lg shadow-indigo-500/20 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-200">Adherence Rate</span>
            <TrendingUp className="w-4 h-4 text-indigo-200" />
          </div>
          <div className="my-2">
            <div className="text-4xl font-black">{Math.round(adherence)}%</div>
            <div className="text-[11px] text-indigo-100 font-medium mt-0.5">
              {adherence >= 80 ? '🌟 Excellent adherence!' : adherence >= 60 ? '⚠️ Fair adherence' : '🚨 Critical low adherence'}
            </div>
          </div>
          {/* Visual Mini Progress Bar */}
          <div className="w-full bg-black/20 h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-400 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, adherence))}%` }}
            />
          </div>
        </div>

        {/* Total Scheduled */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Recorded</span>
          <div className="text-3xl font-extrabold text-[#0B1437] my-1">{total}</div>
          <span className="text-[11px] text-slate-500">Scheduled doses in period</span>
        </div>

        {/* Taken Doses */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Doses Taken</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-3xl font-extrabold text-emerald-600 my-1">{taken}</div>
          <span className="text-[11px] text-emerald-700 font-medium">Successfully logged & stock updated</span>
        </div>

        {/* Missed Doses */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-600 uppercase tracking-wider">Doses Missed</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-3xl font-extrabold text-rose-600 my-1">{missed}</div>
          <span className="text-[11px] text-rose-700 font-medium">Recorded missed doses</span>
        </div>

        {/* Snoozed Doses */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">Postponed / Snoozed</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-3xl font-extrabold text-amber-600 my-1">{snoozed}</div>
          <span className="text-[11px] text-amber-700 font-medium">Postponed reminder events</span>
        </div>
      </div>

      {/* Filter Tabs & Interval Selectors */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Interval Tabs: Daily, Weekly, Monthly */}
        <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-2xl border border-slate-200">
          <button
            onClick={() => setInterval('daily')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
              interval === 'daily' ? 'bg-[#0B1437] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📅 Daily (Today)
          </button>
          <button
            onClick={() => setInterval('weekly')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
              interval === 'weekly' ? 'bg-[#0B1437] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📊 Weekly (7 Days)
          </button>
          <button
            onClick={() => setInterval('monthly')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
              interval === 'monthly' ? 'bg-[#0B1437] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            📈 Monthly (30 Days)
          </button>
        </div>

        {/* Action Filter */}
        <div className="flex items-center space-x-2">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Status:</span>
          {['all', 'TAKEN', 'MISSED', 'SNOOZED'].map((act) => (
            <button
              key={act}
              onClick={() => setActionFilter(act)}
              className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all ${
                actionFilter === act
                  ? act === 'TAKEN'
                    ? 'bg-emerald-600 text-white font-bold'
                    : act === 'MISSED'
                    ? 'bg-rose-600 text-white font-bold'
                    : act === 'SNOOZED'
                    ? 'bg-amber-600 text-white font-bold'
                    : 'bg-blue-600 text-white font-bold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {act === 'all' ? 'All Records' : act}
            </button>
          ))}
        </div>
      </div>

      {/* History Log Table & Records */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-extrabold text-[#0B1437]">
            {interval === 'daily' ? 'Today\'s Intake Records' : interval === 'weekly' ? '7-Day Dose History Log' : '30-Day Medication History Log'}
          </h3>
          <span className="text-xs text-slate-400 font-medium">
            Showing {items.length} dose record{items.length !== 1 ? 's' : ''}
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400 font-medium">
            Loading medication history records...
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-slate-400 space-y-2">
            <History className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs font-medium">No dose history records found for the selected interval and filter.</p>
            <p className="text-[11px] text-slate-400">Respond to scheduled reminders to generate history activity logs.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] tracking-wider font-extrabold">
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Scheduled</th>
                  <th className="py-3 px-3">Medication</th>
                  <th className="py-3 px-3">Dosage / Form</th>
                  <th className="py-3 px-3">Actual Response Time</th>
                  <th className="py-3 px-3">Dose Status</th>
                  <th className="py-3 px-3">Snooze Details</th>
                  <th className="py-3 px-3">Response Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((log) => {
                  const act = log.action.toUpperCase()
                  const responseTime = log.taken_at ? new Date(log.taken_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-3 font-mono font-medium text-slate-600">
                        {log.log_date}
                      </td>
                      <td className="py-3.5 px-3 font-mono font-bold text-slate-800">
                        {log.scheduled_time}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="font-bold text-[#0B1437]">{log.medicine_name}</span>
                        {log.health_condition && (
                          <span className="block text-[10px] text-slate-400 italic">{log.health_condition}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="font-semibold text-blue-600">{log.dosage}</span>
                        <span className="text-slate-400 text-[11px] ml-1">({log.form})</span>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-slate-700">
                        {responseTime}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase inline-flex items-center space-x-1 ${
                          act === 'TAKEN'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : act === 'MISSED'
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}>
                          {act === 'TAKEN' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                          {act === 'MISSED' && <AlertTriangle className="w-3 h-3 text-rose-600" />}
                          {act === 'SNOOZED' && <Clock className="w-3 h-3 text-amber-600" />}
                          <span>{act}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-[11px] text-slate-500">
                        {log.snooze_count > 0 ? (
                          <span className="font-semibold text-amber-700">
                            Snoozed {log.snooze_count}x
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-[11px] text-slate-600 italic">
                        {log.notes || '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
