import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { useAuth } from '../context/AuthContext'
import {
  BarChart2, TrendingUp, CheckCircle2, AlertTriangle, Clock,
  Download, ShieldCheck, Layers, Sun, Moon, Award, RefreshCw
} from 'lucide-react'

export default function AnalyticsDashboardModule({ showToast, targetPatientId = null }) {
  const { user } = useAuth()
  const role = user?.role?.toUpperCase() || 'PATIENT'

  const [days, setDays] = useState(7)
  const [analytics, setAnalytics] = useState(null)
  const [platformStats, setPlatformStats] = useState(null)
  const [loading, setLoading] = useState(false)

  const loadAnalytics = async (windowDays = days) => {
    setLoading(true)
    try {
      const q = targetPatientId
        ? `?days=${windowDays}&patient_id=${targetPatientId}`
        : `?days=${windowDays}`
      const res = await api.get(`/analytics/adherence${q}`)
      setAnalytics(res.data)

      if (role === 'ADMIN' || role === 'CAREGIVER') {
        try {
          const pRes = await api.get('/analytics/platform')
          setPlatformStats(pRes.data)
        } catch {
          setPlatformStats(null)
        }
      }
    } catch (err) {
      console.error('Failed to load adherence analytics:', err)
      showToast && showToast('Failed to fetch adherence analytics.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAnalytics(days)
  }, [days, targetPatientId, role])

  const handleExportReport = () => {
    if (!analytics) return
    const payload = {
      generated_at: new Date().toISOString(),
      report_window_days: days,
      adherence_analytics: analytics,
      platform_summary: platformStats,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `pillsync_adherence_report_${days}d.json`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast && showToast(`✓ Downloaded ${days}-Day Clinical Adherence Report!`)
  }

  const trend = analytics?.daily_trend || []
  const byCategory = analytics?.by_disease_category || []
  const byPeriod = analytics?.by_time_period || []

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0B1437] via-blue-900 to-indigo-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/10 text-blue-200 text-[11px] font-semibold mb-2 backdrop-blur-md border border-white/15">
              <BarChart2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Milestone 4 • Adherence Analytics & Clinical Reporting</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Medication Adherence & Insights Dashboard
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 mt-1 max-w-2xl">
              Visualizes 7-day & 30-day dose adherence trends, time-of-day consistency, disease-category grouping, and platform-wide clinical governance reports.
            </p>
          </div>

          <div className="flex items-center space-x-2 flex-wrap gap-2">
            <div className="bg-white/10 p-1 rounded-xl border border-white/15 flex items-center">
              {[7, 30].map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    days === d ? 'bg-white text-[#0B1437]' : 'text-blue-200 hover:text-white'
                  }`}
                >
                  {d} Days
                </button>
              ))}
            </div>
            <button
              onClick={handleExportReport}
              className="flex items-center space-x-1.5 px-4 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs shadow-lg transition-all"
            >
              <Download className="w-4 h-4" />
              <span>Export Report</span>
            </button>
            <button
              onClick={() => loadAnalytics(days)}
              className="p-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/15"
              title="Refresh Analytics"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl p-5 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-500/20">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-blue-100">
            <span>Adherence Rate</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="text-4xl font-black mt-2">{analytics?.overall_adherence_rate ?? 100}%</div>
          <div className="w-full h-2 bg-black/20 rounded-full mt-3 overflow-hidden">
            <div
              className="h-full bg-emerald-400 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, analytics?.overall_adherence_rate ?? 100)}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-400">
            <span>Consistency Score</span>
            <Award className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-3xl font-black text-[#0B1437] mt-2">{analytics?.consistency_score ?? 100}%</div>
          <div className="text-[11px] text-slate-500 mt-1">
            Days achieving &ge;75% dose compliance
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-400">
            <span>Current Streak</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-black text-emerald-600 mt-2">
            {analytics?.current_streak_days ?? 0} Day(s)
          </div>
          <div className="text-[11px] text-emerald-700 mt-1">Zero missed doses in active streak</div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-400">
            <span>Dose Breakdown</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline space-x-3 mt-2">
            <span className="text-2xl font-black text-emerald-600">{analytics?.total_taken ?? 0} <span className="text-[10px] font-bold">Taken</span></span>
            <span className="text-xl font-black text-rose-600">{analytics?.total_missed ?? 0} <span className="text-[10px] font-bold">Missed</span></span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Snoozed: {analytics?.total_snoozed ?? 0} across {days} days
          </div>
        </div>
      </div>

      {/* Daily Trend Chart + Time-of-Day Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Adherence Visual Bar Chart */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#0B1437]">{days}-Day Adherence Trend Chart</h3>
              <p className="text-[11px] text-slate-400">Daily Taken vs Missed intake compliance</p>
            </div>
            <div className="flex items-center space-x-3 text-[11px] font-semibold">
              <span className="flex items-center space-x-1 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                <span>Taken</span>
              </span>
              <span className="flex items-center space-x-1 text-rose-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" />
                <span>Missed</span>
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end justify-between gap-1.5 pt-4 px-1 overflow-x-auto">
            {(days > 14 ? trend.slice(-14) : trend).map((pt) => {
              const maxVal = Math.max(4, ...trend.map((p) => p.total || 0))
              const takenH = Math.round((pt.taken / maxVal) * 140)
              const missedH = Math.round((pt.missed / maxVal) * 140)
              return (
                <div key={pt.date} className="flex-1 min-w-[26px] flex flex-col items-center space-y-1.5 group">
                  <div className="text-[9px] font-bold text-slate-500 opacity-80 group-hover:opacity-100">
                    {pt.total > 0 ? `${Math.round(pt.adherence_rate)}%` : '—'}
                  </div>
                  <div className="w-full max-w-[26px] h-36 bg-slate-100 rounded-xl flex flex-col justify-end overflow-hidden p-0.5">
                    {missedH > 0 && (
                      <div
                        className="w-full bg-rose-400 rounded-t-md transition-all"
                        style={{ height: `${Math.max(6, missedH)}px` }}
                        title={`Missed: ${pt.missed}`}
                      />
                    )}
                    {takenH > 0 && (
                      <div
                        className="w-full bg-emerald-500 rounded-md transition-all"
                        style={{ height: `${Math.max(6, takenH)}px` }}
                        title={`Taken: ${pt.taken}`}
                      />
                    )}
                  </div>
                  <span className="text-[9px] font-semibold text-slate-400 truncate">{pt.label}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Time-of-Day Consistency */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-extrabold text-[#0B1437]">Time-of-Day Adherence Breakdown</h3>
            <p className="text-[11px] text-slate-400">Compliance performance across daily dosing slots</p>
          </div>

          <div className="space-y-3.5">
            {byPeriod.map((p) => (
              <div key={p.period} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-700 flex items-center space-x-1.5">
                    {p.period === 'Night' ? (
                      <Moon className="w-3.5 h-3.5 text-indigo-600" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-amber-500" />
                    )}
                    <span>{p.period}</span>
                  </span>
                  <span className="text-slate-600 font-mono text-[11px]">
                    {p.taken}/{p.total} taken ({p.adherence_rate}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      p.adherence_rate >= 80
                        ? 'bg-emerald-500'
                        : p.adherence_rate >= 50
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${p.total > 0 ? p.adherence_rate : 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Disease-Based Medication Organization (PDF Section 7) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-[#0B1437] flex items-center space-x-2">
              <Layers className="w-4 h-4 text-blue-600" />
              <span>Disease-Based Medication Organization & Adherence</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Grouped across Diabetes, Blood Pressure, Heart Health, Thyroid, Antibiotics, and Vitamins
            </p>
          </div>
        </div>

        {byCategory.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-6">
            Add active medications to view disease-category analytics.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {byCategory.map((cat) => (
              <div key={cat.category} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800">{cat.category}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                    {cat.medicine_count} Med(s)
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Taken: <strong className="text-emerald-700">{cat.taken}</strong> • Missed: <strong className="text-rose-600">{cat.missed}</strong></span>
                  <span className="font-bold text-slate-800">{cat.adherence_rate}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full"
                    style={{ width: `${cat.adherence_rate}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Platform-Wide Governance Analytics (Caregiver & Admin Roles) */}
      {platformStats && (
        <div className="bg-[#0B1437] text-white rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="text-sm font-extrabold flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Platform-Wide Clinical & DevOps Telemetry ({role})</span>
            </h3>
            <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
              System Healthy
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-2xl font-black">{platformStats.total_users}</div>
              <div className="text-[10px] text-slate-300">Total Users ({platformStats.total_patients} Pat / {platformStats.total_caregivers} Care)</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-2xl font-black text-emerald-400">{platformStats.platform_adherence_rate}%</div>
              <div className="text-[10px] text-slate-300">Global Adherence Rate</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-2xl font-black text-purple-300">{platformStats.total_ocr_scans}</div>
              <div className="text-[10px] text-slate-300">OCR Prescriptions Scanned</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-2xl font-black text-amber-300">{platformStats.low_stock_alerts_count}</div>
              <div className="text-[10px] text-slate-300">Active Low-Stock Alerts</div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
