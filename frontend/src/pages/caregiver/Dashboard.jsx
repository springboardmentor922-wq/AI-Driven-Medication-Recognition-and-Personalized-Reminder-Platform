import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, BarChart3, Bell, CalendarClock, CheckCircle2, Package, Users, XCircle } from "lucide-react";
import CaregiverLayout from "../../layouts/CaregiverLayout";
import AdherenceDoughnut from "../../components/common/AdherenceDoughnut";
import StatusBadge from "../../components/common/StatusBadge";
import { caregiverService } from "../../services/caregiverService";
import { patientService } from "../../services/patientService";

export default function CaregiverDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState({});
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  useEffect(() => {
    caregiverService.getDashboard()
      .then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const handleReminder = async (doseId) => {
    setSending((s) => ({ ...s, [doseId]: true }));
    try {
      await caregiverService.sendReminder(doseId);
      alert("Reminder sent to patient!");
    } catch (e) { alert(e.message); }
    finally { setSending((s) => ({ ...s, [doseId]: false })); }
  };

  const summary = data?.summary || {};
  const adh = data?.adherence?.summary || {};
  const trends = data?.adherence?.trends || [];
  const attentionDoses = data?.attention_doses || [];
  const refillAlerts = data?.refill_alerts || [];
  const patients = data?.assigned_patients || [];

  return (
    <CaregiverLayout title="Caregiver Dashboard" subtitle={today}>
      {error && <div className="alert alert-error">{error}</div>}
      {loading ? <div className="empty-state">Loading dashboard…</div> : (
        <>
          <div className="stats-grid">
            <div className="stat-card"><div><div className="stat-label">Assigned Patients</div><div className="stat-value">{summary.assigned_patients_count ?? 0}</div></div><div className="stat-icon blue"><Users size={22} /></div></div>
            <div className="stat-card"><div><div className="stat-label">Doses Taken Today</div><div className="stat-value">{summary.doses_taken_today ?? 0}</div></div><div className="stat-icon green"><CheckCircle2 size={22} /></div></div>
            <div className="stat-card"><div><div className="stat-label">Missed Doses</div><div className="stat-value">{summary.missed_doses ?? 0}</div></div><div className="stat-icon red"><XCircle size={22} /></div></div>
            <div className="stat-card"><div><div className="stat-label">Refill Alerts</div><div className="stat-value">{summary.refill_alerts_count ?? 0}</div></div><div className="stat-icon amber"><Package size={22} /></div></div>
          </div>

          {attentionDoses.length > 0 && (
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="card-header">
                <h2 className="card-title"><AlertTriangle size={18} style={{ verticalAlign: "middle", marginRight: 6, color: "var(--warning)" }} />Doses Needing Attention</h2>
                <Link to="/caregiver/schedule" className="btn btn-secondary btn-sm">View All</Link>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {attentionDoses.slice(0, 5).map((d) => (
                  <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 14px", background: "#fff9f0", borderRadius: 10, border: "1px solid #fde68a", flexWrap: "wrap", gap: 10 }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{d.patient_name} — {d.medicine_name} <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{d.strength}</span></div>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>Scheduled: {d.scheduled_time?.slice(0, 5)} · <StatusBadge status={d.status} /></div>
                    </div>
                    {d.reminder_eligible && d.status === "pending" && (
                      <button className="btn btn-warning btn-sm" onClick={() => handleReminder(d.id)} disabled={sending[d.id]}>
                        <Bell size={13} /> {sending[d.id] ? "Sending…" : "Send Reminder"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="dashboard-grid">
            <div className="card">
              <div className="card-header"><h2 className="card-title"><CalendarClock size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />My Patients</h2>
                <Link to="/caregiver/patients" className="btn btn-secondary btn-sm">All Patients</Link>
              </div>
              {patients.length === 0 ? <div className="empty-state">No patients assigned yet.</div> : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {patients.map((p) => (
                    <div key={p.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", background: "#f8fafc", borderRadius: 10 }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{p.name}</div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{p.health_conditions?.map((c) => c.condition_name).join(", ") || "No conditions recorded"}</div>
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                        {p.medicines?.length ?? 0} medicines
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
              <div className="card-header" style={{ width: "100%" }}>
                <h2 className="card-title"><BarChart3 size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />7-Day Adherence</h2>
                <Link to="/caregiver/adherence" className="btn btn-secondary btn-sm">Report</Link>
              </div>
              <AdherenceDoughnut taken={adh.doses_taken ?? 0} missed={adh.doses_missed ?? 0} pending={adh.doses_pending ?? 0} adherencePercentage={adh.adherence_percentage ?? 0} />
              {trends.length > 0 && (
                <div style={{ width: "100%", paddingTop: 4 }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: 6 }}>Daily Trend</div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 48 }}>
                    {trends.map((t) => (
                      <div key={t.period} style={{ flex: 1 }}>
                        <div style={{ width: "100%", background: t.adherence_percentage >= 80 ? "var(--success)" : t.adherence_percentage >= 50 ? "var(--warning)" : "var(--danger)", borderRadius: 3, height: `${Math.max(6, (t.adherence_percentage / 100) * 40)}px` }} title={`${t.period}: ${t.adherence_percentage}%`} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {refillAlerts.length > 0 && (
            <div className="card" style={{ marginTop: 20 }}>
              <div className="card-header"><h2 className="card-title"><Package size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />Refill Alerts</h2>
                <Link to="/caregiver/stock" className="btn btn-secondary btn-sm">View Stock</Link>
              </div>
              <div className="table-wrap"><table>
                <thead><tr><th>Patient</th><th>Medicine</th><th>Remaining</th><th>Est. Days</th><th>Status</th></tr></thead>
                <tbody>
                  {refillAlerts.map((s) => (
                    <tr key={s.id}>
                      <td>{s.patient_name}</td>
                      <td style={{ fontWeight: 600 }}>{s.medicine_name} <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{s.strength}</span></td>
                      <td style={{ color: "var(--danger)", fontWeight: 600 }}>{Number(s.quantity_remaining).toFixed(1)} {s.unit}</td>
                      <td>{s.estimated_days_remaining != null ? `~${s.estimated_days_remaining} days` : "0"}</td>
                      <td><StatusBadge status={s.refill_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}
        </>
      )}
    </CaregiverLayout>
  );
}
