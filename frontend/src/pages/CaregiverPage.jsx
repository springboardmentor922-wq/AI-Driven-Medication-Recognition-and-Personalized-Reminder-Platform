import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, Trash2, UserPlus, Users } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

export default function CaregiverPage() {
  const { user, activeProfileId, setActiveProfileId } = useAuth();
  const { showToast } = useNotifications();
  const [assignments, setAssignments] = useState([]);
  const [report, setReport] = useState(null);
  const [caregiverEmail, setCaregiverEmail] = useState("caregiver@pillsync.health");

  const loadData = useCallback(async () => {
    try {
      const assignRes = await api.get("/caregivers/assignments");
      setAssignments(assignRes.data);
      if (user?.role === "caregiver" || user?.role === "admin") {
        const repRes = await api.get("/analytics/caregiver-report");
        setReport(repRes.data);
      }
    } catch (err) {
      showToast(err.response?.data?.detail || "Failed to load caregiver hub", "error");
    }
  }, [user?.role, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!activeProfileId) return;
    try {
      await api.post("/caregivers/assignments", {
        caregiver_email: caregiverEmail,
        patient_profile_id: activeProfileId,
        permission_level: "full",
      });
      showToast("Caregiver assigned to patient profile!");
      loadData();
    } catch (err) {
      showToast(err.response?.data?.detail || "Assignment failed", "error");
    }
  };

  const handleRemove = async (id) => {
    try {
      await api.delete(`/caregivers/assignments/${id}`);
      showToast("Caregiver assignment removed");
      loadData();
    } catch (err) {
      showToast(err.response?.data?.detail || "Removal failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Caregiver Monitoring & Collaboration</h1>
        <p className="text-sm text-slate-500">
          Assign caregivers for missed-dose alerts, refill notifications, and multi-patient monitoring.
        </p>
      </div>

      {/* Caregiver Monitoring Report (for Caregiver / Admin) */}
      {report && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500">ASSIGNED PATIENTS</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {report.assigned_patients_count}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500">UNREAD ALERTS</div>
              <div className="text-2xl font-bold text-rose-600 mt-1">
                {report.unread_alerts_count}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500">MONITORING STATUS</div>
              <div className="text-sm font-bold text-emerald-700 mt-2 flex items-center gap-1.5">
                <CheckCircle className="h-4 w-4" /> Real-time Alerts Active
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {report.patients.map((p) => (
              <div key={p.patient_profile_id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900">{p.patient_name}</h3>
                    <div className="text-xs text-slate-500">
                      {p.relationship_label} • {p.active_medicines_count} active medicines
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveProfileId(p.patient_profile_id)}
                    className="px-3 py-1.5 rounded-xl bg-teal-50 text-teal-700 text-xs font-semibold hover:bg-teal-100"
                  >
                    Switch Profile
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-3">
                  <div>
                    <div className="text-slate-500">14d Adherence</div>
                    <div className="font-bold text-teal-700">{p.adherence_percentage_14d}%</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Missed (14d)</div>
                    <div className="font-bold text-rose-600">{p.missed_doses_14d}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Low Stock</div>
                    <div className="font-bold text-amber-700">{p.low_stock_alerts.length}</div>
                  </div>
                </div>

                {p.low_stock_alerts.length > 0 && (
                  <div className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>{p.low_stock_alerts[0].alert_message}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assign Caregiver Form */}
      {activeProfileId && (
        <form
          onSubmit={handleAssign}
          className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Assign Caregiver by Email (to Active Patient Profile)
            </label>
            <input
              type="email"
              required
              value={caregiverEmail}
              onChange={(e) => setCaregiverEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 text-sm font-semibold flex items-center gap-1.5"
          >
            <UserPlus className="h-4 w-4" /> Assign Caregiver
          </button>
        </form>
      )}

      {/* Active Assignments Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
          <Users className="h-4 w-4 text-teal-600" /> Active Caregiver Assignments
        </h2>
        {assignments.length === 0 ? (
          <p className="text-xs text-slate-500">No caregiver assignments configured.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {assignments.map((a) => (
              <div key={a.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {a.caregiver_name} ({a.caregiver_email})
                  </div>
                  <div className="text-slate-500">
                    Monitoring: <strong>{a.patient_name}</strong> • Permission: {a.permission_level}
                  </div>
                </div>
                <button
                  onClick={() => handleRemove(a.id)}
                  className="text-slate-400 hover:text-rose-600 p-1.5"
                  title="Remove assignment"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
