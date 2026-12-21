import { useCallback, useEffect, useState } from "react";
import { Download, Mail } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

export default function AnalyticsPage() {
  const { activeProfileId } = useAuth();
  const { showToast, fetchNotifications } = useNotifications();
  const [days, setDays] = useState(14);
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [refillPredictions, setRefillPredictions] = useState([]);

  const loadAnalytics = useCallback(async () => {
    try {
      const q = activeProfileId ? `patient_profile_id=${activeProfileId}&` : "";
      const qSingle = activeProfileId ? `?patient_profile_id=${activeProfileId}` : "";
      const [sumRes, histRes, refRes] = await Promise.all([
        api.get(`/adherence/summary?${q}days=${days}`),
        api.get(`/adherence/history?${q}limit=40`),
        api.get(`/refill/predictions${qSingle}`),
      ]);
      setSummary(sumRes.data);
      setHistory(histRes.data.history);
      setRefillPredictions(refRes.data.predictions || []);
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to load analytics", "error");
    }
  }, [activeProfileId, days, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleExportCsv = async () => {
    try {
      const q = activeProfileId ? `?patient_profile_id=${activeProfileId}` : "";
      const res = await api.get(`/adherence/export.csv${q}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "pillsync_medication_history.csv");
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast("Medication history CSV downloaded!");
    } catch {
      showToast("Failed to export CSV", "error");
    }
  };

  const handleSendRefillEmail = async (medId, medName) => {
    try {
      const res = await api.post(`/refill/request-email/${medId}`, {});
      showToast(`Refill request email (${res.data.delivery_status}) for ${medName}`);
      fetchNotifications();
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to send refill email", "error");
    }
  };

  const trendData = (summary?.daily_trend || []).map((d) => ({
    ...d,
    adherence_pct: d.adherence_percentage ?? null,
  }));

  const refillChartData = refillPredictions.map((p) => ({
    name: p.medicine_name,
    days_remaining: p.days_remaining,
    remaining_stock: p.remaining_stock,
    risk_level: p.risk_level,
  }));

  const lowStockCount = refillPredictions.filter((p) => p.needs_refill).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Adherence, Refill & Health Analytics Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Weekly & monthly adherence trends, refill depletion forecasts, missed-dose analysis, and CSV reports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-white border border-slate-200 rounded-xl p-1 flex">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  days === d ? "bg-teal-600 text-white" : "text-slate-600"
                }`}
              >
                {d}D
              </button>
            ))}
          </div>
          <button
            onClick={handleExportCsv}
            className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV Report
          </button>
        </div>
      </div>

      {/* KPI Row */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500">ADHERENCE SCORE</div>
            <div className="text-2xl font-bold text-teal-700 mt-1">
              {summary.adherence_percentage}%
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500">TAKEN DOSES</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">{summary.taken_doses}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500">MISSED DOSES</div>
            <div className="text-2xl font-bold text-rose-600 mt-1">{summary.missed_doses}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500">CONSISTENCY STREAK</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              {summary.consistency_streak_days} days
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-500">REFILL ALERTS</div>
            <div className="text-2xl font-bold text-amber-600 mt-1">{lowStockCount}</div>
          </div>
        </div>
      )}

      {/* Charts Row 1: Daily Taken/Missed & Adherence Trend % */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-base font-bold text-slate-900 mb-4">Daily Taken vs Missed Doses</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="taken" name="Taken" fill="#0d9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="missed" name="Missed" fill="#e11d48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-base font-bold text-slate-900 mb-4">Adherence Consistency Trend (%)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="adherence_pct"
                  name="Adherence %"
                  stroke="#0d9488"
                  fill="#99f6e4"
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Refill Depletion Analytics & Disease Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Refill Prediction Analytics (Days Remaining per Medicine)
            </h2>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={refillChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} unit="d" />
                <Tooltip />
                <Bar dataKey="days_remaining" name="Days Remaining" radius={[4, 4, 0, 0]}>
                  {refillChartData.map((entry, idx) => (
                    <Cell
                      key={`cell-${idx}`}
                      fill={
                        entry.risk_level === "healthy"
                          ? "#10b981"
                          : entry.risk_level === "low"
                          ? "#f59e0b"
                          : "#e11d48"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {refillPredictions.map((pred) => (
              <div key={pred.medicine_id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900">
                    {pred.medicine_name} ({pred.dosage})
                  </span>
                  <span className="text-slate-500 ml-2">
                    Stock: {pred.remaining_stock} • Refill by {pred.recommended_refill_date}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold capitalize ${
                      pred.risk_level === "healthy"
                        ? "bg-emerald-100 text-emerald-800"
                        : pred.risk_level === "low"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {pred.days_remaining}d left
                  </span>
                  {pred.needs_refill && (
                    <button
                      type="button"
                      onClick={() => handleSendRefillEmail(pred.medicine_id, pred.medicine_name)}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 font-semibold"
                    >
                      <Mail className="h-3 w-3" /> Email Refill
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Adherence by Disease</h2>
          <div className="space-y-3">
            {(summary?.by_disease_category || []).map((row) => (
              <div key={row.disease_category} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-700">{row.disease_category}</span>
                  <span className="text-teal-700">{row.adherence_percentage}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-teal-600 rounded-full"
                    style={{ width: `${row.adherence_percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-700 uppercase mb-2">
              Missed Doses by Time Slot
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(summary?.missed_by_time_slot || []).map((slot) => (
                <div key={slot.time_slot} className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="capitalize text-slate-600">{slot.time_slot}: </span>
                  <strong className="text-rose-600">{slot.missed_count}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Medication History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
        <h2 className="text-base font-bold text-slate-900 mb-3">Medication Consumption History</h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-4">Date & Time</th>
              <th className="py-2 pr-4">Medicine</th>
              <th className="py-2 pr-4">Disease Category</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {history.slice(0, 20).map((row) => (
              <tr key={row.id}>
                <td className="py-2.5 pr-4 text-slate-500">
                  {new Date(row.recorded_at).toLocaleString()}
                </td>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  {row.medicine_name} ({row.dosage})
                </td>
                <td className="py-2.5 pr-4 text-slate-600">{row.disease_category}</td>
                <td className="py-2.5 pr-4">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold capitalize ${
                      row.status === "taken"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {row.status}
                  </span>
                </td>
                <td className="py-2.5 font-medium text-slate-700">{row.quantity_consumed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
