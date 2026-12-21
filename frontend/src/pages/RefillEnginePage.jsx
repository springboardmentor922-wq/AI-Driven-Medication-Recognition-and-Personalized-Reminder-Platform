import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bell, CalendarClock, Mail, PackagePlus, TrendingDown } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

const RISK_STYLES = {
  depleted: "bg-rose-100 text-rose-800 border-rose-200",
  critical: "bg-rose-50 text-rose-800 border-rose-200",
  low: "bg-amber-50 text-amber-900 border-amber-200",
  healthy: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

export default function RefillEnginePage() {
  const { activeProfileId } = useAuth();
  const { showToast, fetchNotifications } = useNotifications();
  const [predictions, setPredictions] = useState([]);
  const [refillAmounts, setRefillAmounts] = useState({});

  const loadPredictions = useCallback(async () => {
    try {
      const q = activeProfileId ? `?patient_profile_id=${activeProfileId}` : "";
      const res = await api.get(`/refill/predictions${q}`);
      setPredictions(res.data.predictions);
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to load refill predictions", "error");
    }
  }, [activeProfileId, showToast]);

  useEffect(() => {
    loadPredictions();
  }, [loadPredictions]);

  const handleEvaluateAlerts = async () => {
    try {
      const q = activeProfileId ? `?patient_profile_id=${activeProfileId}` : "";
      const res = await api.post(`/refill/evaluate-alerts${q}`);
      showToast(`Evaluated ${res.data.evaluated_count} medicines; ${res.data.alerts_triggered} alert(s) active.`);
      fetchNotifications();
      loadPredictions();
    } catch (err) {
      showToast(err.response?.data?.detail || "Evaluation failed", "error");
    }
  };

  const handleLogRefill = async (medId, medName) => {
    const qty = Number(refillAmounts[medId] || 30);
    try {
      await api.post(`/medicines/${medId}/stock`, {
        quantity_added: qty,
        notes: "Refill logged from AI Refill Prediction Engine",
      });
      showToast(`Refilled +${qty} units for ${medName}`);
      loadPredictions();
    } catch (err) {
      showToast(err.response?.data?.detail || "Refill update failed", "error");
    }
  };

  const handleRequestRefillEmail = async (medId, medName) => {
    try {
      const res = await api.post(`/refill/request-email/${medId}`, {});
      showToast(`Refill request email (${res.data.delivery_status}) sent for ${medName}`);
      fetchNotifications();
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to send refill email", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI Refill Prediction Engine</h1>
          <p className="text-sm text-slate-500">
            Monitors remaining stock, scheduled daily dosage, and missed-dose history to predict depletion dates.
          </p>
        </div>
        <button
          onClick={handleEvaluateAlerts}
          className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 text-sm font-semibold flex items-center gap-2 shadow-sm"
        >
          <Bell className="h-4 w-4" /> Run Low-Stock & Caregiver Alert Scan
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {predictions.map((pred) => {
          const pct = Math.min(
            100,
            Math.round((pred.remaining_stock / Math.max(pred.initial_quantity, 1)) * 100)
          );
          return (
            <div
              key={pred.medicine_id}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">
                    {pred.medicine_name}{" "}
                    <span className="text-sm font-normal text-slate-500">({pred.dosage})</span>
                  </h3>
                  <span className="text-xs text-slate-500">{pred.disease_category}</span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase border ${
                    RISK_STYLES[pred.risk_level] || RISK_STYLES.healthy
                  }`}
                >
                  {pred.risk_level} ({pred.days_remaining}d left)
                </span>
              </div>

              {pred.alert_message && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{pred.alert_message}</span>
                </div>
              )}

              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
                  <span>
                    Remaining Stock: {pred.remaining_stock} / {pred.initial_quantity}
                  </span>
                  <span>{pct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pred.risk_level === "healthy"
                        ? "bg-emerald-500"
                        : pred.risk_level === "low"
                        ? "bg-amber-500"
                        : "bg-rose-600"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-xl p-3">
                <div className="flex items-center gap-2">
                  <TrendingDown className="h-4 w-4 text-slate-500" />
                  <div>
                    <div className="text-slate-500">Effective Daily Use</div>
                    <div className="font-bold text-slate-800">
                      {pred.avg_daily_consumption} / day
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-slate-500" />
                  <div>
                    <div className="text-slate-500">Depletion Date</div>
                    <div className="font-bold text-slate-800">{pred.estimated_depletion_date}</div>
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Recommended Refill By</div>
                  <div className="font-bold text-teal-700">{pred.recommended_refill_date}</div>
                </div>
                <div>
                  <div className="text-slate-500">14d Adherence Factor</div>
                  <div className="font-bold text-slate-800">
                    {pred.recent_adherence_rate}% ({pred.missed_doses_last_14d} missed)
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="number"
                  min="1"
                  placeholder="30"
                  value={refillAmounts[pred.medicine_id] ?? 30}
                  onChange={(e) =>
                    setRefillAmounts({ ...refillAmounts, [pred.medicine_id]: e.target.value })
                  }
                  className="w-20 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
                <button
                  onClick={() => handleLogRefill(pred.medicine_id, pred.medicine_name)}
                  className="flex-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white py-2 px-3 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <PackagePlus className="h-4 w-4" /> Log Refill
                </button>
                <button
                  type="button"
                  onClick={() => handleRequestRefillEmail(pred.medicine_id, pred.medicine_name)}
                  className="rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 py-2 px-3 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Mail className="h-4 w-4" /> Email Refill Request
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
