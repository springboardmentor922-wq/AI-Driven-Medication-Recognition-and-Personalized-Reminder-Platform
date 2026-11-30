import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  Package,
  Pill,
  RefreshCw,
  XCircle,
} from "lucide-react";
import PatientLayout from "../../layouts/PatientLayout";
import AdherenceDoughnut from "../../components/common/AdherenceDoughnut";
import StatusBadge from "../../components/common/StatusBadge";
import { patientService } from "../../services/patientService";

function StatCard({ label, value, icon: Icon, color = "blue", sub }) {
  return (
    <div className="stat-card">
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {sub && <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 2 }}>{sub}</div>}
      </div>
      <div className={`stat-icon ${color}`}>
        <Icon size={22} />
      </div>
    </div>
  );
}

export default function PatientDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const load = async () => {
    try {
      setLoading(true);
      const d = await patientService.getDashboard();
      setData(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const summary = data?.summary || {};
  const adh = data?.adherence?.summary || {};
  const trends = data?.adherence?.trends || [];
  const todayDoses = data?.today_schedule || [];
  const refillAlerts = data?.refill_alerts || [];

  return (
    <PatientLayout title="My Dashboard" subtitle={today}>
      {error && <div className="alert alert-error">{error}</div>}
      {loading ? (
        <div className="empty-state">Loading dashboard…</div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="stats-grid">
            <StatCard label="Active Medicines" value={summary.total_medicines ?? 0} icon={Pill} color="blue" />
            <StatCard label="Taken Today" value={summary.doses_taken ?? 0} icon={CheckCircle2} color="green"
              sub={`of ${summary.doses_today ?? 0} scheduled`} />
            <StatCard label="Missed Today" value={summary.doses_missed ?? 0} icon={XCircle} color="red" />
            <StatCard label="Refill Alerts" value={summary.refill_alerts_count ?? 0} icon={Package} color="amber" />
          </div>

          {/* Refill Alerts Banner */}
          {refillAlerts.length > 0 && (
            <div className="alert alert-warning" style={{ marginBottom: 20 }}>
              <AlertTriangle size={16} />
              <div>
                <strong>Refill needed:</strong>{" "}
                {refillAlerts.map((r) => `${r.medicine_name} (${r.refill_status})`).join(" • ")}
                {" — "}
                <Link to="/patient/stock" style={{ color: "var(--warning)", fontWeight: 600 }}>Manage Stock →</Link>
              </div>
            </div>
          )}

          <div className="dashboard-grid">
            {/* Today's Schedule */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title"><CalendarCheck size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />Today's Medication Schedule</h2>
                <Link to="/patient/schedule" className="btn btn-secondary btn-sm">View All</Link>
              </div>
              {todayDoses.length === 0 ? (
                <div className="empty-state">No doses scheduled for today.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Medicine</th><th>Time</th><th>Dose</th><th>Status</th></tr></thead>
                    <tbody>
                      {todayDoses.map((d) => (
                        <tr key={d.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{d.medicine_name}</div>
                            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{d.strength}</div>
                          </td>
                          <td style={{ color: "var(--text-secondary)" }}>
                            {d.scheduled_time ? d.scheduled_time.slice(0, 5) : "—"}
                          </td>
                          <td>{d.units_per_dose} {d.units_per_dose === 1 ? "tablet" : "tablets"}</td>
                          <td><StatusBadge status={d.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Adherence Doughnut */}
            <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
              <div className="card-header" style={{ width: "100%" }}>
                <h2 className="card-title"><BarChart3 size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />7-Day Adherence</h2>
                <Link to="/patient/adherence" className="btn btn-secondary btn-sm">Report</Link>
              </div>
              <AdherenceDoughnut
                taken={adh.doses_taken ?? 0}
                missed={adh.doses_missed ?? 0}
                pending={adh.doses_pending ?? 0}
                adherencePercentage={adh.adherence_percentage ?? 0}
              />
              {/* Trend Sparkline (simple bars) */}
              {trends.length > 0 && (
                <div style={{ width: "100%", paddingTop: 8 }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: 6 }}>Daily Trend</div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 48 }}>
                    {trends.map((t) => (
                      <div key={t.period} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
                        <div
                          style={{
                            width: "100%",
                            background: t.adherence_percentage >= 80 ? "var(--success)" : t.adherence_percentage >= 50 ? "var(--warning)" : "var(--danger)",
                            borderRadius: 3,
                            height: `${Math.max(6, (t.adherence_percentage / 100) * 40)}px`,
                          }}
                          title={`${t.period}: ${t.adherence_percentage}%`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>Quick Actions</h2>
            <div className="quick-actions-grid">
              <Link to="/patient/schedule" className="quick-action-tile">
                <CalendarCheck size={22} style={{ color: "var(--primary)" }} />
                <div><div style={{ fontWeight: 600 }}>Mark Today's Doses</div><div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Record taken medications</div></div>
              </Link>
              <Link to="/patient/medicines" className="quick-action-tile">
                <Pill size={22} style={{ color: "var(--success)" }} />
                <div><div style={{ fontWeight: 600 }}>My Medicines</div><div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>View or add medicines</div></div>
              </Link>
              <Link to="/patient/prescriptions" className="quick-action-tile">
                <RefreshCw size={22} style={{ color: "var(--warning)" }} />
                <div><div style={{ fontWeight: 600 }}>Upload Prescription</div><div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>Import from PDF or image</div></div>
              </Link>
              <Link to="/patient/stock" className="quick-action-tile">
                <Package size={22} style={{ color: "var(--danger)" }} />
                <div><div style={{ fontWeight: 600 }}>Check Stock</div><div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>View & update quantities</div></div>
              </Link>
            </div>
          </div>
        </>
      )}
    </PatientLayout>
  );
}
