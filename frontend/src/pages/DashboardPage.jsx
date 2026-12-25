import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Flame,
  Package,
  Pill,
  RefreshCw,
  Sun,
  Sunset,
  Moon,
  XCircle,
} from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

const SLOT_CONFIG = {
  morning: { label: "Morning", icon: Sun, badge: "bg-amber-100 text-amber-800" },
  afternoon: { label: "Afternoon", icon: Sunset, badge: "bg-orange-100 text-orange-800" },
  night: { label: "Night", icon: Moon, badge: "bg-indigo-100 text-indigo-800" },
  custom: { label: "Custom", icon: Clock, badge: "bg-slate-100 text-slate-800" },
};

export default function DashboardPage({ onNavigate }) {
  const { activeProfileId } = useAuth();
  const { showToast, fetchNotifications } = useNotifications();
  const [dashboard, setDashboard] = useState(null);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = activeProfileId ? `?patient_profile_id=${activeProfileId}` : "";
      const [dashRes, remRes] = await Promise.all([
        api.get(`/analytics/dashboard${q}`),
        api.get(`/reminders${q}`),
      ]);
      setDashboard(dashRes.data);
      setReminders(remRes.data);
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to load dashboard", "error");
    } finally {
      setLoading(false);
    }
  }, [activeProfileId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReminderAction = async (reminderId, action) => {
    try {
      const res = await api.post(`/reminders/${reminderId}/action`, {
        action,
        snooze_minutes: 15,
      });
      if (action === "taken") {
        showToast("Dose marked as Taken. Stock & adherence updated!");
      } else if (action === "snooze") {
        showToast("Reminder snoozed for 15 minutes", "warning");
      } else {
        showToast("Dose marked as Missed. Caregiver notified.", "warning");
      }
      if (res.data.refill_prediction?.needs_refill) {
        showToast(res.data.refill_prediction.alert_message, "warning");
      }
      await Promise.all([loadData(), fetchNotifications()]);
    } catch (err) {
      showToast(err.response?.data?.detail || "Action failed", "error");
    }
  };

  if (loading && !dashboard) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading PillSync dashboard...</div>;
  }

  const pendingOrSnoozed = reminders.filter((r) => ["pending", "sent", "snoozed"].includes(r.status));
  const completedToday = reminders.filter((r) => ["taken", "missed"].includes(r.status));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Medication Dashboard</h1>
          <p className="text-sm text-slate-500">
            Daily schedule, adherence tracking, and AI-powered refill intelligence.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onNavigate("ocr")}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-sm font-semibold shadow-sm transition"
          >
            + Scan Prescription (OCR)
          </button>
          <button
            onClick={loadData}
            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-sm text-slate-700 flex items-center gap-1.5"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Low Stock Banner */}
      {dashboard?.low_stock_alerts?.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-amber-900">
                AI Refill Warning ({dashboard.low_stock_alerts.length} medicine
                {dashboard.low_stock_alerts.length > 1 ? "s" : ""} running low)
              </h3>
              <p className="text-xs text-amber-800 mt-0.5">
                {dashboard.low_stock_alerts[0].alert_message}
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate("refill")}
            className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 text-xs font-semibold"
          >
            Open Refill Engine
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span>30-DAY ADHERENCE</span>
            <CheckCircle2 className="h-4 w-4 text-teal-600" />
          </div>
          <div className="text-3xl font-bold text-slate-900">
            {dashboard?.monthly_adherence_percentage ?? 100}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            7-day rate: {dashboard?.weekly_adherence_percentage ?? 100}%
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span>CONSISTENCY STREAK</span>
            <Flame className="h-4 w-4 text-orange-500" />
          </div>
          <div className="text-3xl font-bold text-slate-900">
            {dashboard?.consistency_streak_days ?? 0} days
          </div>
          <div className="text-xs text-slate-500 mt-1">Continuous adherence streak</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span>DUE REMINDERS</span>
            <Clock className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="text-3xl font-bold text-slate-900">{pendingOrSnoozed.length}</div>
          <div className="text-xs text-slate-500 mt-1">
            {completedToday.length} doses resolved today
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-2">
            <span>ACTIVE MEDICINES</span>
            <Package className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-3xl font-bold text-slate-900">
            {dashboard?.active_medicines_count ?? 0}
          </div>
          <div className="text-xs text-rose-600 font-medium mt-1">
            {dashboard?.low_stock_count ?? 0} low stock alert(s)
          </div>
        </div>
      </div>

      {/* Today's Reminders & Disease Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Today&apos;s Dose Reminders</h2>
            <button
              onClick={() => onNavigate("reminders")}
              className="text-xs font-semibold text-teal-600 hover:text-teal-700"
            >
              View All
            </button>
          </div>

          {reminders.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No reminders scheduled yet. Add a medicine to generate reminders.
            </p>
          ) : (
            <div className="space-y-3">
              {reminders.slice(0, 8).map((rem) => {
                const slot = SLOT_CONFIG[rem.time_slot] || SLOT_CONFIG.custom;
                const SlotIcon = slot.icon;
                const isResolved = rem.status === "taken" || rem.status === "missed";
                return (
                  <div
                    key={rem.id}
                    className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:border-teal-200 transition"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${slot.badge}`}>
                        <SlotIcon className="h-3.5 w-3.5" />
                        <span>{rem.scheduled_time}</span>
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-slate-900">
                          {rem.medicine_name}{" "}
                          <span className="text-slate-500 font-normal">({rem.dosage})</span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {rem.disease_category} • {rem.quantity_per_dose} unit/dose
                          {rem.status === "snoozed" && " • Snoozed"}
                        </div>
                      </div>
                    </div>

                    {isResolved ? (
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                          rem.status === "taken"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {rem.status}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleReminderAction(rem.id, "taken")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Taken
                        </button>
                        <button
                          onClick={() => handleReminderAction(rem.id, "snooze")}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold"
                        >
                          Snooze
                        </button>
                        <button
                          onClick={() => handleReminderAction(rem.id, "missed")}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-1"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Missed
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Disease Organization & Prescription Expiry */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-base font-bold text-slate-900 mb-3">Disease Organization</h2>
            <div className="space-y-2">
              {(dashboard?.disease_distribution || []).map((item) => (
                <div
                  key={item.disease_category}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <Pill className="h-4 w-4 text-teal-600" />
                    <span>{item.disease_category}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-xs font-bold">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {dashboard?.prescription_expiry_alerts?.length > 0 && (
            <div className="bg-white rounded-2xl border border-rose-200 p-5">
              <h2 className="text-sm font-bold text-rose-900 mb-2">Prescription Expiry Alerts</h2>
              <div className="space-y-2">
                {dashboard.prescription_expiry_alerts.map((rx) => (
                  <div key={rx.prescription_id} className="text-xs text-rose-800 bg-rose-50 rounded-xl p-3">
                    <strong>{rx.doctor_name || "Prescription"}</strong> expires on{" "}
                    <strong>{rx.expiry_date}</strong> ({rx.days_left} days left).
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
