import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { sound } from '../utils/sound'
import {
  TrendingUp, AlertTriangle, CheckCircle2, Bell, RefreshCw,
  Calendar, Package, Calculator, Zap, ShieldCheck, ArrowRight
} from 'lucide-react'

export default function RefillForecastModule({ onRefresh, showToast, targetPatientId = null }) {
  const [forecastData, setForecastData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [notifying, setNotifying] = useState(false)

  // Interactive What-If Estimator (matches PDF Page 6 example: 60 tablets / 2 per day = 30 days)
  const [simStock, setSimStock] = useState(60)
  const [simDailyDose, setSimDailyDose] = useState(2)
  const simDays = simDailyDose > 0 ? (simStock / simDailyDose).toFixed(1) : '0.0'

  const loadForecast = async () => {
    setLoading(true)
    try {
      const q = targetPatientId ? `?patient_id=${targetPatientId}` : ''
      const res = await api.get(`/analytics/refill-forecast${q}`)
      setForecastData(res.data)
    } catch (err) {
      console.error('Failed to load refill forecast:', err)
      showToast && showToast('Could not load refill forecast data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadForecast()
  }, [targetPatientId])

  const handleSendRefillAlerts = async () => {
    setNotifying(true)
    try {
      const q = targetPatientId ? `?patient_id=${targetPatientId}&days_threshold=10` : '?days_threshold=10'
      const res = await api.post(`/analytics/refill-alerts/notify${q}`)
      sound.playSuccessChime()
      showToast && showToast(`✓ ${res.data.message}`)
    } catch (err) {
      console.error('Failed triggering refill alerts:', err)
      showToast && showToast('Failed to send refill notifications.')
    } finally {
      setNotifying(false)
    }
  }

  const handleQuickRestock = async (medId, medName, qty = 30) => {
    try {
      await api.post(`/medicines/${medId}/refill`, { quantity: qty })
      sound.playRefillTone()
      showToast && showToast(`+${qty} units restocked for ${medName}! Forecast updated.`)
      loadForecast()
      onRefresh && onRefresh()
    } catch (err) {
      showToast && showToast('Failed to restock medicine.')
    }
  }

  const forecasts = forecastData?.forecasts || []

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-[#0B1437] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/10 text-amber-100 text-[11px] font-semibold mb-2 backdrop-blur-md border border-white/15">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Milestone 3 & 4 • AI Refill Prediction Engine</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Predictive Stock & Refill Forecasting
            </h2>
            <p className="text-xs sm:text-sm text-amber-100/90 mt-1 max-w-2xl">
              Continuously calculates daily burn rates from dosage schedules and recent intake velocity to forecast stock depletion dates and notify patients & caregivers ahead of time.
            </p>
          </div>
          <div className="flex items-center space-x-2 flex-wrap gap-2">
            <button
              onClick={handleSendRefillAlerts}
              disabled={notifying}
              className="flex items-center space-x-1.5 px-4 py-2.5 rounded-2xl bg-white hover:bg-amber-50 text-amber-900 font-extrabold text-xs shadow-lg transition-all hover:scale-105 disabled:opacity-60"
            >
              <Bell className="w-4 h-4 text-amber-600" />
              <span>{notifying ? 'Sending Alerts...' : 'Trigger Low-Stock Alerts'}</span>
            </button>
            <button
              onClick={loadForecast}
              className="p-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/20 transition-colors"
              title="Recalculate forecasts"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Monitored Medicines</div>
          <div className="text-3xl font-black text-[#0B1437] mt-1">{forecastData?.total_active_medicines ?? 0}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active prescriptions tracked</div>
        </div>

        <div className="bg-rose-50/70 p-5 rounded-3xl border border-rose-200 shadow-xs">
          <div className="text-[11px] font-bold text-rose-700 uppercase tracking-wider flex items-center justify-between">
            <span>Critical (&le; 3 Days)</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-3xl font-black text-rose-700 mt-1">{forecastData?.critical_refill_count ?? 0}</div>
          <div className="text-[11px] text-rose-600 mt-0.5">Immediate refill required</div>
        </div>

        <div className="bg-amber-50/70 p-5 rounded-3xl border border-amber-200 shadow-xs">
          <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider flex items-center justify-between">
            <span>Refill Soon (&le; 7 Days)</span>
            <Calendar className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-3xl font-black text-amber-700 mt-1">{forecastData?.upcoming_refill_count ?? 0}</div>
          <div className="text-[11px] text-amber-700 mt-0.5">Arrange pharmacy pickup</div>
        </div>

        <div className="bg-emerald-50/70 p-5 rounded-3xl border border-emerald-200 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider flex items-center justify-between">
            <span>Healthy Supply (&gt; 7d)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-black text-emerald-700 mt-1">{forecastData?.healthy_count ?? 0}</div>
          <div className="text-[11px] text-emerald-700 mt-0.5">Sufficient stock available</div>
        </div>
      </div>

      {/* Live Forecast Cards */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-[#0B1437]">Live Medication Stock Burn-Rate Forecast</h3>
            <p className="text-xs text-slate-400">
              Formula: Remaining Stock ÷ Adherence-Adjusted Burn Rate = Estimated Days Remaining
            </p>
          </div>
        </div>

        {forecasts.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            No active medications found. Add medicines or import via Prescription OCR to generate refill predictions.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {forecasts.map((item) => {
              const isCritical = item.risk_level === 'CRITICAL'
              const isSoon = item.risk_level === 'LOW_SOON'
              const pct = Math.min(100, Math.round(((item.days_remaining || 0) / 30) * 100))

              return (
                <div
                  key={item.medicine_id}
                  className={`p-5 rounded-2xl border space-y-3 transition-all ${
                    isCritical
                      ? 'bg-rose-50/40 border-rose-200'
                      : isSoon
                      ? 'bg-amber-50/40 border-amber-200'
                      : 'bg-slate-50/50 border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-extrabold text-slate-900">💊 {item.medicine_name}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                          {item.dosage}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {item.disease_category} • {item.frequency} ({item.effective_daily_burn_rate} doses/day burn rate)
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase ${
                        isCritical
                          ? 'bg-rose-100 text-rose-800 border border-rose-300'
                          : isSoon
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      }`}
                    >
                      {item.risk_level === 'LOW_SOON' ? 'REFILL SOON' : item.risk_level}
                    </span>
                  </div>

                  {/* Stock Runway Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-700">Stock: {item.current_stock} {item.form}(s)</span>
                      <span className={isCritical ? 'text-rose-700' : isSoon ? 'text-amber-700' : 'text-emerald-700'}>
                        ~{item.days_remaining} Days Left
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-slate-200/70">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isCritical ? 'bg-rose-500' : isSoon ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>

                  {/* Dates & Notification Message */}
                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="bg-white/80 p-2 rounded-xl border border-slate-200/60">
                      <div className="text-slate-400">Est. Depletion Date</div>
                      <div className="font-bold text-slate-800 font-mono">{item.estimated_depletion_date}</div>
                    </div>
                    <div className="bg-white/80 p-2 rounded-xl border border-slate-200/60">
                      <div className="text-slate-400">Recommended Refill By</div>
                      <div className="font-bold text-blue-700 font-mono">{item.recommended_refill_date}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                    <span className="text-[11px] text-slate-600 italic truncate" title={item.alert_message}>
                      {item.alert_message}
                    </span>
                    <button
                      onClick={() => handleQuickRestock(item.medicine_id, item.medicine_name, 30)}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shrink-0 transition-colors"
                    >
                      +30 Restock
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Interactive Burn-Rate Estimator */}
      <div className="bg-[#0B1437] text-white rounded-3xl p-6 shadow-xl grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-7 space-y-2">
          <div className="inline-flex items-center space-x-1.5 text-amber-300 text-xs font-bold">
            <Calculator className="w-4 h-4" />
            <span>Interactive Refill Burn-Rate Simulator</span>
          </div>
          <h3 className="text-lg font-extrabold">Test Supply Runout Formula</h3>
          <p className="text-xs text-slate-300">
            Example: <strong>60 Tablets</strong> at <strong>2 Tablets Per Day</strong> &rarr; <strong>60 &divide; 2 = 30 Days</strong>. Trigger a refill warning 5 days before depletion.
          </p>
        </div>

        <div className="md:col-span-5 grid grid-cols-3 gap-3 bg-white/10 p-4 rounded-2xl border border-white/10">
          <div>
            <label className="block text-[10px] text-slate-300 font-semibold mb-1">Quantity</label>
            <input
              type="number"
              min={1}
              value={simStock}
              onChange={(e) => setSimStock(Math.max(1, parseInt(e.target.value || '1', 10)))}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white text-slate-900 font-bold text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-300 font-semibold mb-1">Doses / Day</label>
            <input
              type="number"
              min={0.5}
              step={0.5}
              value={simDailyDose}
              onChange={(e) => setSimDailyDose(Math.max(0.5, parseFloat(e.target.value || '1')))}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white text-slate-900 font-bold text-xs"
            />
          </div>
          <div className="flex flex-col justify-center text-center">
            <span className="text-[10px] text-amber-300 font-bold">Days Left</span>
            <span className="text-xl font-black text-white">{simDays}d</span>
          </div>
        </div>
      </div>
    </div>
  )
}
