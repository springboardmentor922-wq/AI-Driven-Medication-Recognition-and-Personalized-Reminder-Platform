import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity, AlertCircle, ArrowLeft, ArrowRight, BarChart3, Bell, BellOff,
  CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, CircleAlert,
  Clock3, FileText, Filter, Heart, History, Package, PackageCheck, Pill,
  RefreshCw, Search, Settings, ShieldCheck, TriangleAlert, TrendingUp,
  TrendingDown, UserRound, Users, X, Zap,
} from "lucide-react";
import api, { getErrorMessage } from "../services/api.js";
import { formatMedicineDose } from "../services/medicines.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Button, Card, EmptyState, Field, LoadingState, Notice, PageTitle } from "../components/UI.jsx";
import ProgressRing from "../components/ProgressRing.jsx";

const AdherenceChart = lazy(() => import("../components/AdherenceChart.jsx"));

// ─── Shared helpers ───────────────────────────────────────────────────────────
const foodLabels = {
  none: "No food restrictions",
  before: "Take before food",
  after: "Take after food",
  with: "Take with food",
};

function formatTime(isoString) {
  if (!isoString) return "";
  const timePart = isoString.includes("T") ? isoString.split("T")[1] : isoString;
  const [hStr, mStr] = timePart.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 || 12;
  return `${displayH}:${m.toString().padStart(2, "0")} ${period}`;
}

function formatDateShort(iso) {
  if (!iso) return "—";
  return new Date(`${iso}T12:00:00`).toLocaleDateString([], { month: "short", day: "numeric" });
}

function StatusBadge({ status }) {
  const map = {
    taken: { bg: "#dcfce7", color: "#15803d", label: "Taken" },
    missed: { bg: "#fee2e2", color: "#b91c1c", label: "Missed" },
    snoozed: { bg: "#ede9fe", color: "#6d28d9", label: "Snoozed" },
    upcoming: { bg: "#dbeafe", color: "#1d4ed8", label: "Upcoming" },
    pending: { bg: "#fef3c7", color: "#b45309", label: "Pending" },
  };
  const s = map[status] || { bg: "#f1f5f9", color: "#64748b", label: status };
  return (
    <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 8, background: s.bg, color: s.color, textTransform: "capitalize" }}>
      {s.label}
    </span>
  );
}

function MetricCard({ icon, label, value, note, tone = "blue" }) {
  const tones = {
    blue: { bg: "#eff6ff", color: "#1d4ed8" },
    green: { bg: "#f0fdf4", color: "#15803d" },
    red: { bg: "#fef2f2", color: "#b91c1c" },
    amber: { bg: "#fffbeb", color: "#b45309" },
    purple: { bg: "#faf5ff", color: "#7c3aed" },
    teal: { bg: "#f0fdfa", color: "#0f766e" },
  };
  const t = tones[tone] || tones.blue;
  return (
    <Card style={{ padding: "18px 20px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: t.bg, color: t.color, display: "grid", placeItems: "center" }}>
          {icon}
        </div>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: "#0f172a", lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#0f172a", marginTop: 4 }}>{label}</div>
      <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{note}</div>
    </Card>
  );
}

// ─── Patient Summary Card ─────────────────────────────────────────────────────
function PatientSummaryCard({ patient }) {
  const isCompleted = patient.today_scheduled > 0 && patient.today_taken === patient.today_scheduled;
  const hasMissed = patient.today_missed > 0;
  const hasLowStock = patient.low_stock_count > 0;
  const adherence = patient.today_adherence ?? 0;

  return (
    <Card className="caregiver-patient-card" style={{ padding: "20px", borderRadius: 16, border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 14, transition: "box-shadow 0.2s", cursor: "pointer" }}
      onMouseEnter={e => e.currentTarget.style.boxShadow = "0 8px 24px rgba(0,0,0,0.08)"}
      onMouseLeave={e => e.currentTarget.style.boxShadow = ""}>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 48, height: 48, borderRadius: 14, background: "linear-gradient(135deg, #3b82f6, #1d4ed8)", color: "#fff", display: "grid", placeItems: "center", fontSize: 18, fontWeight: 800, flexShrink: 0 }}>
            {patient.full_name?.[0]?.toUpperCase() || "P"}
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>{patient.full_name}</h3>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "#64748b" }}>
              {patient.age != null ? `${patient.age} yrs` : "Age not specified"}
              {patient.contact_number ? ` · ${patient.contact_number}` : ""}
            </p>
          </div>
        </div>
        <div>
          {hasLowStock ? (
            <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 12, background: "#fff7ed", color: "#c2410c", border: "1px solid #ffedd5", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <TriangleAlert size={11} /> Low Stock
            </span>
          ) : hasMissed ? (
            <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 12, background: "#fef2f2", color: "#dc2626", border: "1px solid #fee2e2", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <CircleAlert size={11} /> Missed Dose
            </span>
          ) : isCompleted ? (
            <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 12, background: "#f0fdf4", color: "#16a34a", border: "1px solid #dcfce7", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <CheckCircle2 size={11} /> All Done
            </span>
          ) : (
            <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 12, background: "#eff6ff", color: "#2563eb", border: "1px solid #dbeafe" }}>
              On Track
            </span>
          )}
        </div>
      </div>

      {/* Health conditions */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {patient.health_conditions?.length ? (
          patient.health_conditions.slice(0, 3).map((item) => (
            <span key={item} style={{ fontSize: 11, background: "#f1f5f9", color: "#475569", padding: "2px 8px", borderRadius: 6, fontWeight: 500 }}>
              {item}
            </span>
          ))
        ) : (
          <span style={{ fontSize: 11, color: "#94a3b8" }}>No health conditions documented</span>
        )}
      </div>

      {/* Stats grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, padding: "12px", background: "#f8fafc", borderRadius: 10 }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", fontWeight: 700, marginBottom: 2 }}>Meds</div>
          <strong style={{ fontSize: 16, color: "#1e293b" }}>{patient.active_medicines_count ?? 0}</strong>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", fontWeight: 700, marginBottom: 2 }}>Taken</div>
          <strong style={{ fontSize: 16, color: "#16a34a" }}>{patient.today_taken ?? 0}/{patient.today_scheduled ?? 0}</strong>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", fontWeight: 700, marginBottom: 2 }}>Adherence</div>
          <strong style={{ fontSize: 16, color: adherence >= 80 ? "#16a34a" : "#d97706" }}>{adherence}%</strong>
        </div>
      </div>

      {/* Action button */}
      <Link
        to={`/caregiver/patients/${patient.patient_id}`}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 0", borderRadius: 10, background: "#eff6ff", color: "#1d4ed8", fontSize: 12, fontWeight: 700, textDecoration: "none", transition: "background 0.15s" }}
        onMouseEnter={e => e.currentTarget.style.background = "#dbeafe"}
        onMouseLeave={e => e.currentTarget.style.background = "#eff6ff"}
      >
        Monitor Patient <ChevronRight size={14} />
      </Link>
    </Card>
  );
}

// ─── CAREGIVER DASHBOARD ──────────────────────────────────────────────────────
export function CaregiverDashboard() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const firstName = user?.full_name?.split(" ")[0] || "Caregiver";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  function load() {
    setLoading(true);
    api.get("/caregivers/dashboard")
      .then(({ data }) => setDashboard(data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  if (loading) return <LoadingState />;

  const summary = dashboard?.summary || {};
  const patients = dashboard?.patients || [];
  const alerts = dashboard?.alerts || [];
  const upcomingDoses = dashboard?.upcoming_doses || [];
  const recentActivity = dashboard?.recent_activity || [];
  const missedAlerts = alerts.filter(a => a.type === "missed_dose");
  const stockAlerts = alerts.filter(a => a.type === "low_stock");

  return (
    <div className="caregiver-dashboard-page" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <Notice>{error}</Notice>

      {/* Welcome Banner */}
      <div className="caregiver-welcome-card" style={{ borderRadius: 20, padding: "28px 32px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 20 }}>
        <div>
          <div style={{ fontSize: 12, color: "#7dd3fc", fontWeight: 700, letterSpacing: 1, marginBottom: 6, textTransform: "uppercase" }}>
            🩺 Caregiver Workspace · {new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}
          </div>
          <h1 style={{ margin: "0 0 8px", fontSize: 28, fontWeight: 800, color: "#fff" }}>
            {greeting}, {firstName}!
          </h1>
          <p style={{ margin: 0, color: "#cbd5e1", fontSize: 13, lineHeight: 1.6, maxWidth: 480 }}>
            {patients.length === 0
              ? "You have no assigned patients yet. Contact your administrator to authorize patient connections."
              : `You are monitoring ${patients.length} patient${patients.length !== 1 ? "s" : ""}. ${summary.doses_taken_today ?? 0} of ${summary.total_scheduled_today ?? 0} doses taken today across all patients.`}
          </p>
          <div style={{ marginTop: 16, display: "flex", gap: 10 }}>
            <Link to="/caregiver/patients" style={{ padding: "9px 18px", borderRadius: 10, background: "#3b82f6", color: "#fff", fontSize: 12, fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Users size={14} /> View All Patients
            </Link>
            {alerts.length > 0 && (
              <Link to="/caregiver/notifications" style={{ padding: "9px 18px", borderRadius: 10, background: "rgba(239,68,68,0.15)", color: "#fca5a5", fontSize: 12, fontWeight: 700, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid rgba(239,68,68,0.3)" }}>
                <Bell size={14} /> {alerts.length} Alert{alerts.length !== 1 ? "s" : ""}
              </Link>
            )}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, minWidth: 220 }}>
          {[
            { label: "Patients", value: summary.assigned_patients ?? 0, color: "#60a5fa" },
            { label: "Taken Today", value: summary.doses_taken_today ?? 0, color: "#4ade80" },
            { label: "Missed Today", value: summary.doses_missed_today ?? 0, color: summary.doses_missed_today > 0 ? "#f87171" : "#4ade80" },
            { label: "Refill Alerts", value: summary.refill_alerts ?? 0, color: summary.refill_alerts > 0 ? "#fbbf24" : "#4ade80" },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ padding: "12px 14px", borderRadius: 12, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>
              <div style={{ fontSize: 20, fontWeight: 800, color }}>{value}</div>
              <div style={{ fontSize: 10, color: "#94a3b8", fontWeight: 600, marginTop: 2 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Metric Cards */}
      <div className="caregiver-metric-grid" style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 14 }}>
        <MetricCard icon={<Users size={20} />} label="Assigned Patients" value={summary.assigned_patients ?? 0} note="Active patient connections" tone="blue" />
        <MetricCard icon={<CheckCircle2 size={20} />} label="Doses Taken Today" value={summary.doses_taken_today ?? 0} note={`Out of ${summary.total_scheduled_today ?? 0} scheduled`} tone="green" />
        <MetricCard icon={<Clock3 size={20} />} label="Pending Doses" value={summary.doses_pending_today ?? 0} note="Awaiting confirmation" tone="amber" />
        <MetricCard icon={<CircleAlert size={20} />} label="Missed Doses" value={summary.doses_missed_today ?? 0} note="Across all patients today" tone="red" />
        <MetricCard icon={<PackageCheck size={20} />} label="Refill Alerts" value={summary.refill_alerts ?? 0} note="Low-stock medicines" tone="amber" />
      </div>

      {/* Alerts Panel */}
      {alerts.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {missedAlerts.length > 0 && (
            <Card style={{ border: "1px solid #fecaca", background: "#fffafa" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: "#fee2e2", color: "#dc2626", display: "grid", placeItems: "center" }}>
                  <CircleAlert size={16} />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#7f1d1d" }}>Missed Dose Alerts</div>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>{missedAlerts.length} dose{missedAlerts.length !== 1 ? "s" : ""} missed</div>
                </div>
              </div>
              <div style={{ display: "grid", gap: 6 }}>
                {missedAlerts.slice(0, 4).map((alert, i) => (
                  <div key={i} style={{ padding: "8px 12px", borderRadius: 8, background: "#fef2f2", border: "1px solid #fee2e2", fontSize: 12 }}>
                    <strong style={{ color: "#1e293b" }}>{alert.patient_name}</strong>
                    <span style={{ color: "#64748b", marginLeft: 6 }}>{alert.message}</span>
                  </div>
                ))}
                {missedAlerts.length > 4 && <div style={{ fontSize: 11, color: "#94a3b8", textAlign: "center" }}>+{missedAlerts.length - 4} more</div>}
              </div>
            </Card>
          )}
          {stockAlerts.length > 0 && (
            <Card style={{ border: "1px solid #fed7aa", background: "#fffaf5" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: "#fef3c7", color: "#d97706", display: "grid", placeItems: "center" }}>
                  <TriangleAlert size={16} />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#78350f" }}>Low Stock Alerts</div>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>{stockAlerts.length} medicine{stockAlerts.length !== 1 ? "s" : ""} need refill</div>
                </div>
              </div>
              <div style={{ display: "grid", gap: 6 }}>
                {stockAlerts.slice(0, 4).map((alert, i) => (
                  <div key={i} style={{ padding: "8px 12px", borderRadius: 8, background: "#fffbeb", border: "1px solid #fef3c7", fontSize: 12 }}>
                    <strong style={{ color: "#1e293b" }}>{alert.patient_name}</strong>
                    <span style={{ color: "#64748b", marginLeft: 6 }}>{alert.message}</span>
                  </div>
                ))}
                {stockAlerts.length > 4 && <div style={{ fontSize: 11, color: "#94a3b8", textAlign: "center" }}>+{stockAlerts.length - 4} more</div>}
              </div>
            </Card>
          )}
        </div>
      )}

      <div className="caregiver-dashboard-panels">
        <Card>
          <div className="card-heading">
            <div><div className="card-kicker">NEXT ON THE PLAN</div><h2>Upcoming medication reminders</h2></div>
            <Link className="subtle-link" to="/caregiver/schedule">Full schedule <ArrowRight size={13} /></Link>
          </div>
          {upcomingDoses.length ? <div className="caregiver-activity-list">
            {upcomingDoses.map((dose, index) => (
              <Link className="caregiver-activity-row" to={`/caregiver/patients/${dose.patient_id}`} key={`${dose.medicine_id}-${dose.scheduled_for}-${index}`}>
                <span className="caregiver-time-chip">{formatTime(dose.snoozed_until || dose.scheduled_for)}</span>
                <span><strong>{dose.name}</strong><small>{dose.patient_name} · {dose.dosage_amount}</small></span>
                <StatusBadge status={dose.status} />
              </Link>
            ))}
          </div> : <EmptyState title="No upcoming doses">Scheduled reminders will appear here for assigned patients.</EmptyState>}
        </Card>
        <Card>
          <div className="card-heading">
            <div><div className="card-kicker">LATEST CONFIRMATIONS</div><h2>Recent patient activity</h2></div>
            <Link className="subtle-link" to="/caregiver/history">Medication history <ArrowRight size={13} /></Link>
          </div>
          {recentActivity.length ? <div className="caregiver-activity-list">
            {recentActivity.map((item) => (
              <Link className="caregiver-activity-row" to={`/caregiver/patients/${item.patient_id}`} key={item.dose_id}>
                <span className={`dose-indicator ${item.status}`} />
                <span><strong>{item.patient_name} · {item.medicine_name}</strong><small>{formatMedicineDose(item)} · {formatTime(item.taken_at || item.scheduled_for)}</small></span>
                <StatusBadge status={item.status} />
              </Link>
            ))}
          </div> : <EmptyState title="No medication activity yet">Dose confirmations and snoozes appear here when patients record them.</EmptyState>}
        </Card>
      </div>

      {/* Patient Cards */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Patient Roster</div>
            <h2 style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 700, color: "#0f172a" }}>Assigned Patients Overview</h2>
          </div>
          <Link to="/caregiver/patients" style={{ fontSize: 12, color: "#2563eb", fontWeight: 700, textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
            View full directory <ArrowRight size={14} />
          </Link>
        </div>

        {patients.length ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
            {patients.map((patient) => (
              <PatientSummaryCard key={patient.patient_id} patient={patient} />
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState title="Your patient care list is empty">
                Patients assigned to you will appear here, along with their medication schedules and care updates.
            </EmptyState>
          </Card>
        )}
      </div>

      <p style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#64748b", margin: 0 }}>
        <ShieldCheck size={14} /> Patient records and medication details are strictly limited to your authorized assignments.
      </p>
    </div>
  );
}

// ─── CAREGIVER PATIENTS PAGE ──────────────────────────────────────────────────
export function CaregiverPatientsPage() {
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("name");

  useEffect(() => {
    api.get("/caregivers/dashboard")
      .then(({ data }) => setDashboard(data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  const allPatients = dashboard?.patients || [];
  const patients = allPatients
    .filter((p) => {
      const term = search.toLowerCase();
      return (
        p.full_name?.toLowerCase().includes(term) ||
        p.email?.toLowerCase().includes(term) ||
        p.health_conditions?.some((c) => c.toLowerCase().includes(term))
      );
    })
    .sort((a, b) => {
      if (sortBy === "adherence") return (b.today_adherence ?? 0) - (a.today_adherence ?? 0);
      if (sortBy === "missed") return (b.today_missed ?? 0) - (a.today_missed ?? 0);
      return (a.full_name || "").localeCompare(b.full_name || "");
    });

  return (
    <div className="caregiver-patients-page" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Caregiver Directory</div>
          <h1 style={{ margin: "4px 0 4px", fontSize: 24, fontWeight: 800, color: "#0f172a" }}>Assigned Patients</h1>
          <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>Monitor adherence and schedule for all authorized patients.</p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <Search size={15} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
            <input
              type="text"
              placeholder="Search by name or condition…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 32, paddingRight: 12, height: 38, borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 13, outline: "none", width: 240, background: "#fff" }}
            />
          </div>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            style={{ height: 38, borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 13, padding: "0 10px", outline: "none", background: "#fff" }}>
            <option value="name">Sort by Name</option>
            <option value="adherence">Sort by Adherence</option>
            <option value="missed">Sort by Missed</option>
          </select>
        </div>
      </div>

      <Notice>{error}</Notice>

      {/* Summary bar */}
      {allPatients.length > 0 && (
        <div style={{ display: "flex", gap: 20, padding: "12px 16px", background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0", flexWrap: "wrap" }}>
          {[
            { label: "Total Assigned", value: allPatients.length, color: "#1d4ed8" },
            { label: "All Doses Taken", value: allPatients.filter(p => p.today_taken === p.today_scheduled && p.today_scheduled > 0).length, color: "#16a34a" },
            { label: "Has Missed Doses", value: allPatients.filter(p => p.today_missed > 0).length, color: "#dc2626" },
            { label: "Low Stock", value: allPatients.filter(p => p.low_stock_count > 0).length, color: "#d97706" },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <strong style={{ fontSize: 18, fontWeight: 800, color }}>{value}</strong>
              <span style={{ fontSize: 11, color: "#64748b" }}>{label}</span>
            </div>
          ))}
        </div>
      )}

      {patients.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
          {patients.map((patient) => (
            <PatientSummaryCard key={patient.patient_id} patient={patient} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="No matching patients found">
            {search ? "No patients matched your search criteria." : "Authorized patient connections will appear here once configured by an administrator."}
          </EmptyState>
        </Card>
      )}
    </div>
  );
}

// ─── ASSIGNED PATIENT DETAIL ──────────────────────────────────────────────────
export function AssignedPatientPage() {
  const { patientId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [scheduleFilter, setScheduleFilter] = useState("all");
  const [activeTab, setActiveTab] = useState("overview");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  function load() {
    if (!patientId) return;
    setLoading(true);
    api.get(`/caregivers/assigned-patients/${encodeURIComponent(patientId)}`)
      .then(({ data: res }) => setData(res))
      .catch((err) => setError(getErrorMessage(err, "Patient details could not be loaded or is not assigned to you.")))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, [patientId]);

  useEffect(() => {
    if (activeTab !== "history" || !patientId) return;
    let active = true;
    setHistoryLoading(true);
    api.get(`/caregivers/assigned-patients/${encodeURIComponent(patientId)}/history?limit=100`)
      .then(({ data: result }) => { if (active) setHistory(result.items || []); })
      .catch((err) => { if (active) setError(getErrorMessage(err)); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [activeTab, patientId]);

  if (loading) return <LoadingState />;
  if (error || !data) {
    return (
      <div style={{ padding: "20px 0" }}>
        <Notice>{error || "Patient not found"}</Notice>
        <Link to="/caregiver" className="button button-secondary" style={{ marginTop: 14 }}>
          <ArrowLeft size={14} /> Back to Caregiver Dashboard
        </Link>
      </div>
    );
  }

  const schedule = data.schedule || [];
  const filteredSchedule = schedule.filter((slot) => {
    if (scheduleFilter === "all") return true;
    if (scheduleFilter === "pending") return slot.status === "upcoming" || slot.status === "snoozed";
    return slot.status === scheduleFilter;
  });

  const activeMedicines = (data.medicines || []).filter((m) => m.status === "active");
  const refillAlerts = data.refill_alerts || [];
  const weeklyData = data.weekly_adherence || [];
  const taken = schedule.filter(s => s.status === "taken").length;
  const missed = schedule.filter(s => s.status === "missed").length;
  const pending = schedule.filter(s => s.status === "upcoming" || s.status === "snoozed").length;
  const nextDose = schedule.find((slot) => slot.status === "upcoming" || slot.status === "snoozed");

  const TABS = [
    { id: "overview", label: "Overview" },
    { id: "schedule", label: "Today's Schedule" },
    { id: "medicines", label: "Medicine Cabinet" },
    { id: "history", label: "Medication History" },
    { id: "adherence", label: "Adherence" },
  ];

  return (
    <div className="caregiver-patient-care-page" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Back */}
      <div>
        <Link to="/caregiver/patients" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "#475569", textDecoration: "none", fontWeight: 600 }}>
          <ArrowLeft size={16} /> Back to Patients
        </Link>
      </div>

      {/* Patient Header */}
      <div className="caregiver-patient-header" style={{ borderRadius: 20, padding: "24px 28px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            <div className="caregiver-patient-avatar" style={{ width: 64, height: 64, borderRadius: 18, color: "#fff", display: "grid", placeItems: "center", fontSize: 24, fontWeight: 800, flexShrink: 0 }}>
              {data.full_name?.[0]?.toUpperCase() || "P"}
            </div>
            <div>
              <div style={{ fontSize: 11, color: "#2563eb", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>Authorized Patient Monitor</div>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: "#0f172a", margin: "4px 0 4px" }}>{data.full_name}</h1>
              <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
                {data.age != null ? `${data.age} years old` : "Age not recorded"}
                {data.date_of_birth ? ` · DOB: ${data.date_of_birth}` : ""}
                {" · "}{data.email}
                {data.contact_number ? ` · ${data.contact_number}` : ""}
              </p>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {data.health_conditions?.length ? (
              data.health_conditions.map((c) => (
                <span key={c.condition_id || c.condition_name} style={{ background: "#e0e7ff", color: "#3730a3", fontSize: 11, fontWeight: 600, padding: "4px 10px", borderRadius: 8 }}>
                  {c.condition_name}
                </span>
              ))
            ) : (
              <span style={{ fontSize: 12, color: "#94a3b8" }}>No health conditions specified</span>
            )}
          </div>
        </div>
      </div>

      {nextDose && (
        <Card className="patient-next-dose">
          <span className="caregiver-time-chip">{formatTime(nextDose.snoozed_until || nextDose.scheduled_for)}</span>
          <div><span className="card-kicker">NEXT UPCOMING DOSE</span><strong>{nextDose.name} · {nextDose.dosage_amount}</strong>
            <small>{formatMedicineDose(nextDose)}{nextDose.food_instruction !== "none" ? ` · ${foodLabels[nextDose.food_instruction] || nextDose.food_instruction}` : ""}</small>
          </div>
          <StatusBadge status={nextDose.status} />
        </Card>
      )}

      {/* Metric Cards */}
      <div className="care-detail-metrics" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
        <MetricCard icon={<Activity size={20} />} label="7-Day Adherence" value={`${data.adherence_percentage ?? 0}%`} note="Last 7 days average" tone={data.adherence_percentage >= 80 ? "green" : "amber"} />
        <MetricCard icon={<Pill size={20} />} label="Active Medicines" value={activeMedicines.length} note="Prescribed cabinet" tone="blue" />
        <MetricCard icon={<CheckCircle2 size={20} />} label="Today Taken" value={`${taken}/${schedule.length}`} note="Doses confirmed" tone="green" />
        <MetricCard icon={<TriangleAlert size={20} />} label="Refill Alerts" value={refillAlerts.length} note="Low-stock medicines" tone={refillAlerts.length > 0 ? "amber" : "green"} />
      </div>

      {/* Refill warning */}
      {refillAlerts.length > 0 && (
        <Card style={{ border: "1px solid #fed7aa", background: "#fffaf0", padding: "16px 20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <TriangleAlert size={18} style={{ color: "#ea580c" }} />
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#9a3412" }}>
              Medication Refill Alert for {data.full_name}
            </h3>
          </div>
          <div style={{ display: "grid", gap: 6 }}>
            {refillAlerts.map((med) => (
              <div key={med.medicine_id} style={{ fontSize: 13, color: "#431407" }}>
                • <strong>{med.name}</strong> has <strong>{med.current_stock} {med.quantity_unit}</strong> remaining. Expected refill: <strong>{med.expected_refill_date || "unavailable"}</strong>.
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Tab Navigation */}
      <div className="care-detail-tabs" style={{ display: "flex", borderBottom: "2px solid #e2e8f0", gap: 0 }}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? "active" : ""}
            onClick={() => setActiveTab(tab.id)}
            style={{
              border: "none", background: "transparent", padding: "10px 20px", fontSize: 13, fontWeight: 700, cursor: "pointer",
              color: activeTab === tab.id ? "#1d4ed8" : "#64748b",
              borderBottom: `2px solid ${activeTab === tab.id ? "#1d4ed8" : "transparent"}`,
              marginBottom: -2, transition: "all 0.15s",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB: Overview */}
      {activeTab === "overview" && (
        <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 18 }}>
          {/* Today's quick schedule */}
          <Card>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Today</div>
              <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>Medication Status</h2>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 14 }}>
              {[
                { label: "Taken", value: taken, color: "#16a34a", bg: "#f0fdf4" },
                { label: "Pending", value: pending, color: "#d97706", bg: "#fffbeb" },
                { label: "Missed", value: missed, color: "#dc2626", bg: "#fef2f2" },
              ].map(({ label, value, color, bg }) => (
                <div key={label} style={{ padding: "12px", borderRadius: 10, background: bg, textAlign: "center" }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color }}>{value}</div>
                  <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>{label}</div>
                </div>
              ))}
            </div>
            {schedule.slice(0, 4).map((slot, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 12px", borderRadius: 8, background: "#f8fafc", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#1d4ed8", minWidth: 56, textAlign: "center", padding: "3px 6px", borderRadius: 6, background: "#eff6ff" }}>
                    {formatTime(slot.scheduled_for)}
                  </span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: slot.status === "taken" ? "#64748b" : "#0f172a", textDecoration: slot.status === "taken" ? "line-through" : "none" }}>{slot.name}</div>
                    <div style={{ fontSize: 11, color: "#94a3b8" }}>{formatMedicineDose(slot)}</div>
                  </div>
                </div>
                <StatusBadge status={slot.status} />
              </div>
            ))}
            {schedule.length > 4 && (
              <button onClick={() => setActiveTab("schedule")} style={{ width: "100%", border: "1px dashed #e2e8f0", borderRadius: 8, background: "transparent", padding: "8px", color: "#64748b", fontSize: 12, cursor: "pointer", marginTop: 4 }}>
                View all {schedule.length} doses →
              </button>
            )}
          </Card>

          {/* Weekly adherence chart */}
          <Card>
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>7-Day Summary</div>
              <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>Weekly Adherence</h2>
            </div>
            <div style={{ height: 160, margin: "10px 0" }}>
              {weeklyData.some((d) => d.scheduled > 0) ? (
                <Suspense fallback={<div style={{ display: "grid", placeItems: "center", height: "100%", color: "#94a3b8" }}>Loading chart…</div>}>
                  <AdherenceChart data={weeklyData} />
                </Suspense>
              ) : (
                <EmptyState title="No data recorded yet">Recorded doses will populate the weekly adherence trend.</EmptyState>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, textAlign: "center", borderTop: "1px solid #f1f5f9", paddingTop: 10 }}>
              {[
                { label: "Scheduled", value: weeklyData.reduce((a, d) => a + d.scheduled, 0), color: "#1e293b" },
                { label: "Taken", value: weeklyData.reduce((a, d) => a + d.taken, 0), color: "#16a34a" },
                { label: "Missed", value: weeklyData.reduce((a, d) => a + d.missed, 0), color: "#dc2626" },
              ].map(({ label, value, color }) => (
                <div key={label}>
                  <div style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>{label}</div>
                  <strong style={{ display: "block", fontSize: 15, color }}>{value}</strong>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB: Today's Schedule */}
      {activeTab === "schedule" && (
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Real-Time Schedule</div>
              <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>Today's Medication Schedule</h2>
            </div>
            <div style={{ display: "flex", background: "#f1f5f9", borderRadius: 8, padding: 3, gap: 2 }}>
              {["all", "taken", "pending", "missed"].map((tab) => (
                <button key={tab} type="button" onClick={() => setScheduleFilter(tab)}
                  style={{ border: "none", background: scheduleFilter === tab ? "#fff" : "transparent", color: scheduleFilter === tab ? "#0f172a" : "#64748b", fontWeight: 700, fontSize: 11, padding: "5px 12px", borderRadius: 6, cursor: "pointer", textTransform: "capitalize", boxShadow: scheduleFilter === tab ? "0 1px 3px rgba(0,0,0,0.06)" : "none" }}>
                  {tab}
                </button>
              ))}
            </div>
          </div>
          {filteredSchedule.length ? (
            <div style={{ display: "grid", gap: 8 }}>
              {filteredSchedule.map((slot, index) => (
                <div key={`${slot.medicine_id}-${slot.scheduled_for}-${index}`}
                  style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderRadius: 10, border: "1px solid #f1f5f9", background: slot.status === "taken" ? "#fafafa" : "#fff" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ minWidth: 70, textAlign: "center", padding: "5px 8px", borderRadius: 8, background: slot.status === "taken" ? "#e2e8f0" : "#eff6ff", color: slot.status === "taken" ? "#64748b" : "#2563eb", fontWeight: 700, fontSize: 12 }}>
                      {formatTime(slot.scheduled_for)}
                    </div>
                    <div>
                      <strong style={{ fontSize: 14, color: slot.status === "taken" ? "#64748b" : "#0f172a", textDecoration: slot.status === "taken" ? "line-through" : "none" }}>
                        {slot.name}
                      </strong>
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                        {formatMedicineDose(slot)}
                        {slot.food_instruction && slot.food_instruction !== "none" && ` · ${foodLabels[slot.food_instruction] || slot.food_instruction}`}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={slot.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No doses in this filter">
              {schedule.length === 0 ? "No doses scheduled for today." : "No doses matching the selected status."}
            </EmptyState>
          )}
        </Card>
      )}

      {/* TAB: Medicine Cabinet */}
      {activeTab === "medicines" && (
        <Card>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Prescribed Medications</div>
            <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>Patient Medicine Cabinet ({data.medicines?.length || 0})</h2>
          </div>
          {data.medicines?.length ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>
              {data.medicines.map((m) => {
                const isLow = m.stock_status !== "sufficient" && m.status === "active";
                const stockPercent = m.initial_quantity > 0 ? Math.min(100, Math.round((m.current_stock / m.initial_quantity) * 100)) : 0;
                return (
                  <div key={m.medicine_id} style={{ padding: "16px", borderRadius: 12, border: `1px solid ${isLow ? "#fecaca" : "#e2e8f0"}`, background: isLow ? "#fffaf0" : "#fff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                      <div>
                        <strong style={{ fontSize: 14, color: "#0f172a" }}>{m.name}</strong>
                        <span style={{ fontSize: 11, color: "#64748b", display: "block", marginTop: 1 }}>
                          {m.medicine_type} {m.strength && `· ${m.strength}`}
                        </span>
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: m.status === "active" ? "#dcfce7" : "#f1f5f9", color: m.status === "active" ? "#15803d" : "#64748b" }}>
                        {m.status}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: "#475569", lineHeight: 1.7, marginBottom: 10 }}>
                      <div>Dosage: <strong>{formatMedicineDose(m) || "Not recorded"}</strong></div>
                      <div>Schedule: <strong>{m.frequency?.replace(/_/g, " ")}</strong></div>
                      <div>Times: <strong>{m.timing_slots?.map((slot) => `${slot.period} ${slot.time.slice(0, 5)}`).join(" · ") || "Not recorded"}</strong></div>
                      <div>Food: <strong>{foodLabels[m.food_instruction] || m.food_instruction}</strong></div>
                      {m.instructions && <div>Instructions: <strong>{m.instructions}</strong></div>}
                      <div>Course: {m.start_date} → {m.end_date}</div>
                      <div>Refill status: <strong>{m.refill_status === "refill_needed" ? "Refill needed" : "In stock"}</strong></div>
                      <div>Daily consumption: <strong>{m.daily_consumption} {m.quantity_unit}/day</strong></div>
                      <div>Expected refill: <strong>{m.expected_refill_date || "Unavailable"}</strong> · Depletion: <strong>{m.expected_depletion_date || "Unavailable"}</strong></div>
                      {m.prescriber_name && <div>Prescriber: <strong>{m.prescriber_name}</strong></div>}
                    </div>
                    <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 4 }}>
                        <span style={{ color: isLow ? "#dc2626" : "#64748b", fontWeight: isLow ? 700 : 500 }}>
                          {isLow ? "⚠ Refill needed: " : "Stock: "}{m.current_stock} {m.quantity_unit} remaining
                        </span>
                        <span style={{ color: "#94a3b8", fontSize: 10 }}>Alert: {m.low_stock_threshold}</span>
                      </div>
                      <div style={{ height: 6, background: "#f1f5f9", borderRadius: 3, overflow: "hidden" }}>
                        <div style={{ width: `${stockPercent}%`, height: "100%", background: isLow ? "#ef4444" : "#3b82f6", borderRadius: 3 }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState title="No medicines prescribed">
              This patient has not yet added any medicines to their profile.
            </EmptyState>
          )}
        </Card>
      )}

      {/* TAB: Adherence */}
      {activeTab === "adherence" && (
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 18 }}>
          <Card>
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Chart View</div>
              <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>7-Day Adherence Trend</h2>
            </div>
            <div style={{ height: 220 }}>
              {weeklyData.some((d) => d.scheduled > 0) ? (
                <Suspense fallback={<div style={{ display: "grid", placeItems: "center", height: "100%", color: "#94a3b8" }}>Loading…</div>}>
                  <AdherenceChart data={weeklyData} />
                </Suspense>
              ) : (
                <EmptyState title="No adherence data">No dose records yet.</EmptyState>
              )}
            </div>
            <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
              {weeklyData.slice().reverse().map(day => {
                const due = day.taken + day.missed;
                const rate = due > 0 ? Math.round((day.taken / due) * 100) : null;
                return (
                  <div key={day.date} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", borderRadius: 8, background: "#f8fafc" }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "#475569", width: 36 }}>{day.label}</span>
                    <span style={{ fontSize: 11, color: "#94a3b8" }}>{day.date}</span>
                    <span style={{ fontSize: 12, color: "#16a34a" }}>{day.taken} taken</span>
                    <span style={{ fontSize: 12, color: day.missed > 0 ? "#dc2626" : "#94a3b8" }}>{day.missed} missed</span>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: rate === null ? "#f1f5f9" : rate >= 80 ? "#dcfce7" : "#fee2e2", color: rate === null ? "#94a3b8" : rate >= 80 ? "#15803d" : "#b91c1c" }}>
                      {rate !== null ? `${rate}%` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
          <Card>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Consistency Score</div>
              <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>Overall Compliance</h2>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "10px 0" }}>
              <ProgressRing value={data.adherence_percentage ?? 0} size={130} />
              <div style={{ marginTop: 14, textAlign: "center" }}>
                <strong style={{ fontSize: 14, color: "#0f172a" }}>
                  {weeklyData.reduce((a, d) => a + d.taken, 0)} of {weeklyData.reduce((a, d) => a + d.scheduled, 0)} doses taken
                </strong>
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "#64748b" }}>
                  7-day adherence rate: <strong style={{ color: data.adherence_percentage >= 80 ? "#16a34a" : "#dc2626" }}>{data.adherence_percentage ?? 0}%</strong>
                </p>
                <p style={{ margin: "8px 0 0", fontSize: 12, color: data.adherence_percentage >= 80 ? "#166534" : "#991b1b", lineHeight: 1.5, maxWidth: 220 }}>
                  {data.adherence_percentage >= 80
                    ? "Excellent adherence. Patient is maintaining their medication schedule well."
                    : "Adherence needs attention. Consider reaching out to the patient."}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}
      {activeTab === "history" && (
        <Card>
          <div className="card-heading"><div><div className="card-kicker">RECORDED DOSE ACTIONS</div><h2>Medication History</h2></div></div>
          {historyLoading ? <LoadingState /> : history.length ? <div className="history-list">
            {history.map((record) => (
              <article className="history-row" key={record.dose_id}>
                <span className={`dose-indicator ${record.status}`} />
                <div className="history-row-main"><strong>{record.medicine_name}</strong><small>
                  {formatMedicineDose(record)} · {new Date(record.scheduled_for).toLocaleString()}
                  {record.taken_at ? ` · Confirmed ${new Date(record.taken_at).toLocaleString()}` : ""}
                  {record.snoozed_until ? ` · Snoozed until ${new Date(record.snoozed_until).toLocaleString()}` : ""}
                </small></div>
                <StatusBadge status={record.status} />
              </article>
            ))}
          </div> : <EmptyState title="No recorded dose actions">Dose confirmations and snoozes for this patient will appear here.</EmptyState>}
        </Card>
      )}
    </div>
  );
}

// ─── CAREGIVER SCHEDULE PAGE ──────────────────────────────────────────────────
export function CaregiverSchedulePage() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPatient, setSelectedPatient] = useState("all");
  const [scheduleData, setScheduleData] = useState({});
  const [loadingSchedule, setLoadingSchedule] = useState(false);

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  useEffect(() => {
    api.get("/caregivers/dashboard")
      .then(({ data }) => {
        const pts = data.patients || [];
        setPatients(pts);
        // Load schedule for first patient or all
        if (pts.length > 0) {
          loadAllSchedules(pts);
        }
      })
      .catch(err => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  async function loadAllSchedules(pts) {
    setLoadingSchedule(true);
    const results = {};
    for (const pt of pts) {
      try {
        const { data } = await api.get(`/caregivers/assigned-patients/${pt.patient_id}/schedule?date=${today}`);
        results[pt.patient_id] = data.items || [];
      } catch (scheduleError) {
        setError(getErrorMessage(scheduleError, "A patient schedule could not be loaded."));
        results[pt.patient_id] = [];
      }
    }
    setScheduleData(results);
    setLoadingSchedule(false);
  }

  if (loading) return <LoadingState />;

  const shownPatients = selectedPatient === "all" ? patients : patients.filter(p => p.patient_id === selectedPatient);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Caregiver View</div>
          <h1 style={{ margin: "4px 0 4px", fontSize: 24, fontWeight: 800, color: "#0f172a" }}>Medication Schedule</h1>
          <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>Today's dose schedule for all assigned patients.</p>
        </div>
        <select
          value={selectedPatient}
          onChange={e => setSelectedPatient(e.target.value)}
          style={{ height: 40, borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 13, padding: "0 12px", outline: "none", background: "#fff" }}>
          <option value="all">All Patients</option>
          {patients.map(p => <option key={p.patient_id} value={p.patient_id}>{p.full_name}</option>)}
        </select>
      </div>
      <Notice>{error}</Notice>

      {patients.length === 0 ? (
        <Card><EmptyState title="No assigned patients">No patient connections have been authorized.</EmptyState></Card>
      ) : loadingSchedule ? (
        <LoadingState />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {shownPatients.map(patient => {
            const slots = scheduleData[patient.patient_id] || [];
            return (
              <Card key={patient.patient_id}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: "#eff6ff", color: "#1d4ed8", display: "grid", placeItems: "center", fontSize: 14, fontWeight: 800 }}>
                      {patient.full_name?.[0] || "P"}
                    </div>
                    <div>
                      <strong style={{ fontSize: 14, color: "#0f172a" }}>{patient.full_name}</strong>
                      <div style={{ fontSize: 11, color: "#64748b" }}>{slots.length} dose{slots.length !== 1 ? "s" : ""} scheduled</div>
                    </div>
                  </div>
                  <Link to={`/caregiver/patients/${patient.patient_id}`} style={{ fontSize: 12, color: "#2563eb", fontWeight: 700, textDecoration: "none" }}>
                    Full View →
                  </Link>
                </div>
                {slots.length ? (
                  <div style={{ display: "grid", gap: 8 }}>
                    {slots.map((slot, i) => (
                      <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", borderRadius: 10, background: "#f8fafc", border: "1px solid #f1f5f9" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "#1d4ed8", minWidth: 60, textAlign: "center", padding: "3px 6px", borderRadius: 6, background: "#eff6ff" }}>
                            {formatTime(slot.scheduled_for)}
                          </span>
                          <div>
                            <strong style={{ fontSize: 13, color: slot.status === "taken" ? "#64748b" : "#0f172a", textDecoration: slot.status === "taken" ? "line-through" : "none" }}>{slot.name}</strong>
                            <div style={{ fontSize: 11, color: "#94a3b8" }}>{formatMedicineDose(slot)}</div>
                          </div>
                        </div>
                        <StatusBadge status={slot.status} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ textAlign: "center", padding: "16px", color: "#94a3b8", fontSize: 13 }}>No doses scheduled for today</div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── CAREGIVER NOTIFICATIONS ──────────────────────────────────────────────────
export function CaregiverNotificationsPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    api.get("/caregivers/dashboard")
      .then(({ data }) => setDashboard(data))
      .catch(err => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  const allAlerts = dashboard?.alerts || [];
  const alerts = filter === "all" ? allAlerts : allAlerts.filter(a => a.type === filter);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Caregiver Alerts</div>
          <h1 style={{ margin: "4px 0 4px", fontSize: 24, fontWeight: 800, color: "#0f172a" }}>Notifications</h1>
          <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>Missed doses and low-stock alerts across all assigned patients.</p>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {["all", "missed_dose", "low_stock"].map(f => (
            <button key={f} type="button" onClick={() => setFilter(f)}
              style={{ border: "none", background: filter === f ? "#1d4ed8" : "#f1f5f9", color: filter === f ? "#fff" : "#64748b", fontWeight: 700, fontSize: 12, padding: "7px 14px", borderRadius: 8, cursor: "pointer" }}>
              {f === "all" ? "All" : f === "missed_dose" ? "Missed Doses" : "Low Stock"}
            </button>
          ))}
        </div>
      </div>
      <Notice>{error}</Notice>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
        <MetricCard icon={<Bell size={20} />} label="Total Alerts" value={allAlerts.length} note="Active notifications" tone="blue" />
        <MetricCard icon={<CircleAlert size={20} />} label="Missed Doses" value={allAlerts.filter(a => a.type === "missed_dose").length} note="Patients who missed doses" tone="red" />
        <MetricCard icon={<TriangleAlert size={20} />} label="Low Stock" value={allAlerts.filter(a => a.type === "low_stock").length} note="Medicines needing refill" tone="amber" />
      </div>

      {alerts.length ? (
        <Card>
          <div style={{ display: "grid", gap: 10 }}>
            {alerts.map((alert, i) => {
              const isMissed = alert.type === "missed_dose";
              return (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "14px 16px", borderRadius: 12, background: isMissed ? "#fef2f2" : "#fffbeb", border: `1px solid ${isMissed ? "#fee2e2" : "#fef3c7"}` }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: isMissed ? "#fee2e2" : "#fef3c7", color: isMissed ? "#dc2626" : "#d97706", display: "grid", placeItems: "center", flexShrink: 0 }}>
                    {isMissed ? <CircleAlert size={18} /> : <TriangleAlert size={18} />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div>
                        <strong style={{ fontSize: 13, color: "#0f172a" }}>{alert.patient_name}</strong>
                        <span style={{ fontSize: 11, fontWeight: 600, marginLeft: 8, padding: "2px 7px", borderRadius: 6, background: isMissed ? "#fee2e2" : "#fef3c7", color: isMissed ? "#b91c1c" : "#b45309" }}>
                          {isMissed ? "Missed Dose" : "Low Stock"}
                        </span>
                      </div>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: 12, color: "#475569" }}>{alert.message}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <Card>
          <EmptyState title="No alerts right now">
            {filter === "all" ? "All patients are on track with their medication schedules." : `No ${filter === "missed_dose" ? "missed dose" : "low stock"} alerts currently.`}
          </EmptyState>
        </Card>
      )}
    </div>
  );
}

// ─── CAREGIVER ADHERENCE REPORTS ──────────────────────────────────────────────
export function CaregiverHistoryPage() {
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [history, setHistory] = useState([]);
  const [period, setPeriod] = useState("weekly");
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/caregivers/dashboard")
      .then(({ data }) => {
        const assigned = data.patients || [];
        setPatients(assigned);
        setPatientId(assigned[0]?.patient_id || "");
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!patientId) {
      setHistory([]);
      return;
    }
    let active = true;
    setLoadingHistory(true);
    api.get(`/caregivers/assigned-patients/${encodeURIComponent(patientId)}/history?limit=200`)
      .then(({ data }) => { if (active) setHistory(data.items || []); })
      .catch((err) => { if (active) setError(getErrorMessage(err)); })
      .finally(() => { if (active) setLoadingHistory(false); });
    return () => { active = false; };
  }, [patientId]);

  if (loading) return <LoadingState />;

  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - (period === "daily" ? 0 : period === "weekly" ? 6 : 29));
  const visibleHistory = history.filter((record) => new Date(record.scheduled_for) >= start);

  return <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
    <PageTitle eyebrow="PATIENT RECORDS" title="Medication history" description="Review dose actions recorded for patients assigned to you." />
    <Notice>{error}</Notice>
    {!patients.length ? <Card><EmptyState title="No assigned patients">When an administrator assigns a patient, their authorized dose history appears here.</EmptyState></Card> : <>
      <Card>
        <div className="caregiver-history-controls">
          <label className="field"><span>Patient</span><select value={patientId} onChange={(event) => setPatientId(event.target.value)}>
            {patients.map((patient) => <option key={patient.patient_id} value={patient.patient_id}>{patient.full_name}</option>)}
          </select></label>
          <div className="caregiver-period-tabs" aria-label="History period">
            {[["daily", "Today"], ["weekly", "7 days"], ["monthly", "30 days"]].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>{label}</button>
            ))}
          </div>
        </div>
      </Card>
      <Card>
        <div className="card-heading"><div><div className="card-kicker">RECORDED DOSE ACTIONS</div><h2>{visibleHistory.length} dose records</h2></div></div>
        {loadingHistory ? <LoadingState /> : visibleHistory.length ? <div className="history-list">
          {visibleHistory.map((record) => <article className="history-row" key={record.dose_id}>
            <span className={`dose-indicator ${record.status}`} />
            <div className="history-row-main"><strong>{record.medicine_name}</strong><small>
              {formatMedicineDose(record)} · {new Date(record.scheduled_for).toLocaleString()}
              {record.taken_at ? ` · Confirmed ${new Date(record.taken_at).toLocaleString()}` : ""}
              {record.snoozed_until ? ` · Snoozed until ${new Date(record.snoozed_until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}
            </small></div>
            <span className={`timeline-status ${record.status}`}>{record.status}</span>
          </article>)}
        </div> : <EmptyState title="No recorded dose actions">No dose records were found for this patient during the selected period.</EmptyState>}
      </Card>
    </>}
  </div>;
}

export function CaregiverAdherencePage() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPatient, setSelectedPatient] = useState("");
  const [reportData, setReportData] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [period, setPeriod] = useState("weekly");

  useEffect(() => {
    api.get("/caregivers/dashboard")
      .then(({ data }) => {
        const pts = data.patients || [];
        setPatients(pts);
        if (pts.length > 0) {
          setSelectedPatient(pts[0].patient_id);
        }
      })
      .catch(err => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedPatient) return;
    setLoadingReport(true);
    api.get(`/caregivers/assigned-patients/${selectedPatient}/reports/adherence?period=${period}`)
      .then(({ data }) => setReportData(data))
      .catch(err => setError(getErrorMessage(err)))
      .finally(() => setLoadingReport(false));
  }, [selectedPatient, period]);

  if (loading) return <LoadingState />;

  const reportDays = reportData?.days || [];
  const adherence = reportData?.adherence_percentage ?? 0;
  const periodLabel = period === "daily" ? "Today" : period === "weekly" ? "7-Day" : "30-Day";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Caregiver Analytics</div>
          <h1 style={{ margin: "4px 0 4px", fontSize: 24, fontWeight: 800, color: "#0f172a" }}>Adherence Reports</h1>
          <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>Patient-wise medication adherence and trend analysis.</p>
        </div>
        <select
          value={selectedPatient}
          onChange={e => setSelectedPatient(e.target.value)}
          style={{ height: 40, borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 13, padding: "0 12px", outline: "none", background: "#fff" }}>
          {patients.map(p => <option key={p.patient_id} value={p.patient_id}>{p.full_name}</option>)}
        </select>
      </div>
      <div className="caregiver-period-tabs" aria-label="Adherence period">
        {[["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"]].map(([value, label]) => (
          <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>{label}</button>
        ))}
      </div>
      <Notice>{error}</Notice>

      {patients.length === 0 ? (
        <Card><EmptyState title="No assigned patients">No patient connections have been authorized.</EmptyState></Card>
      ) : loadingReport ? (
        <LoadingState />
      ) : reportData ? (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14 }}>
            <MetricCard icon={<Activity size={20} />} label={`${periodLabel} Adherence`} value={`${adherence}%`} note="Recorded and scheduled doses" tone={adherence >= 80 ? "green" : "amber"} />
            <MetricCard icon={<CalendarDays size={20} />} label="Scheduled Doses" value={reportData.total_scheduled} note={`In this ${period} period`} tone="blue" />
            <MetricCard icon={<CheckCircle2 size={20} />} label="Doses Taken" value={reportData.total_taken} note={`Confirmed in ${period}`} tone="green" />
            <MetricCard icon={<CircleAlert size={20} />} label="Doses Missed" value={reportData.total_missed} note={`Missed in ${period}`} tone="red" />
            <MetricCard icon={<Clock3 size={20} />} label="Pending Doses" value={reportData.total_pending} note={`Not yet due in ${period}`} tone="amber" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 18 }}>
            <Card>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase" }}>Chart</div>
                <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>{periodLabel} Adherence Trend for {patients.find((p) => p.patient_id === selectedPatient)?.full_name}</h2>
              </div>
              <div style={{ height: 200 }}>
                {reportDays.some(d => d.scheduled > 0) ? (
                  <Suspense fallback={<div style={{ display: "grid", placeItems: "center", height: "100%", color: "#94a3b8" }}>Loading…</div>}>
                    <AdherenceChart data={reportDays} />
                  </Suspense>
                ) : (
                  <EmptyState title="No data">No dose records yet for this patient.</EmptyState>
                )}
              </div>
            </Card>
            <Card>
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase" }}>Consistency</div>
                <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>Compliance Score</h2>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "10px 0" }}>
                <ProgressRing value={adherence} size={130} />
                <div style={{ marginTop: 14, textAlign: "center" }}>
                  <p style={{ margin: "8px 0 0", fontSize: 12, color: adherence >= 80 ? "#166534" : "#991b1b", lineHeight: 1.5, maxWidth: 200 }}>
                    {adherence >= 80
                      ? "Excellent. Patient is maintaining medication consistently."
                      : "Below target. Consider scheduling a check-in with this patient."}
                  </p>
                </div>
              </div>
            </Card>
          </div>
          <Card>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase" }}>Medicine Breakdown</div>
              <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>Adherence by medicine</h2>
            </div>
            {reportData.medicines?.length ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead><tr>{["Medicine", "Dosage", "Scheduled", "Taken", "Missed", "Pending", "Adherence"].map((heading) => <th key={heading} style={{ padding: 10, borderBottom: "1px solid #e2e8f0", color: "#64748b", fontSize: 10 }}>{heading}</th>)}</tr></thead>
              <tbody>{reportData.medicines.map((medicine) => <tr key={medicine.medicine_id}>
                <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9" }}><strong>{medicine.medicine_name}</strong>{medicine.strength && <small style={{ display: "block", color: "#64748b" }}>{medicine.strength}</small>}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9" }}>{formatMedicineDose(medicine)}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9" }}>{medicine.scheduled}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9", color: "#16a34a" }}>{medicine.taken}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9", color: medicine.missed ? "#dc2626" : "#64748b" }}>{medicine.missed}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9" }}>{medicine.pending}</td>
                <td style={{ padding: 10, borderBottom: "1px solid #f1f5f9" }}>{medicine.adherence_percentage}%</td>
              </tr>)}</tbody>
            </table></div> : <EmptyState title="No medicine activity in this period">Medicine adherence appears here when there are scheduled doses.</EmptyState>}
          </Card>
          {/* Day-by-day breakdown */}
          <Card>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase" }}>Day-by-Day</div>
              <h2 style={{ margin: "4px 0 0", fontSize: 16, fontWeight: 700 }}>Daily Adherence Breakdown</h2>
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {reportDays.slice().reverse().map(day => {
                const due = day.taken + day.missed;
                const rate = due > 0 ? Math.round((day.taken / due) * 100) : null;
                return (
                  <div key={day.date} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 10, background: "#f8fafc" }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "#475569", width: 40 }}>{day.label}</span>
                    <span style={{ fontSize: 11, color: "#94a3b8", flex: 1 }}>{day.date}</span>
                    <span style={{ fontSize: 12, color: "#16a34a", fontWeight: 600 }}>{day.taken} taken</span>
                    <span style={{ fontSize: 12, color: day.missed > 0 ? "#dc2626" : "#94a3b8", fontWeight: 600 }}>{day.missed} missed</span>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 8, background: rate === null ? "#f1f5f9" : rate >= 80 ? "#dcfce7" : "#fee2e2", color: rate === null ? "#94a3b8" : rate >= 80 ? "#15803d" : "#b91c1c" }}>
                      {rate !== null ? `${rate}%` : "No doses"}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}

// ─── CAREGIVER REFILL ALERTS ──────────────────────────────────────────────────
export function CaregiverRefillAlertsPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/caregivers/dashboard")
      .then(({ data }) => setDashboard(data))
      .catch(err => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  const stockAlerts = (dashboard?.alerts || []).filter(a => a.type === "low_stock");
  const patients = dashboard?.patients || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Stock Management</div>
        <h1 style={{ margin: "4px 0 4px", fontSize: 24, fontWeight: 800, color: "#0f172a" }}>Refill Alerts</h1>
        <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>Low-stock medicines requiring refill across all assigned patients.</p>
      </div>
      <Notice>{error}</Notice>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
        <MetricCard icon={<PackageCheck size={20} />} label="Refill Alerts" value={stockAlerts.length} note="Medicines below threshold" tone={stockAlerts.length > 0 ? "amber" : "green"} />
        <MetricCard icon={<Users size={20} />} label="Affected Patients" value={new Set(stockAlerts.map(a => a.patient_name)).size} note="Patients with low stock" tone="blue" />
        <MetricCard icon={<CheckCircle2 size={20} />} label="OK Patients" value={patients.filter(p => p.low_stock_count === 0).length} note="Adequate stock levels" tone="green" />
      </div>

      {stockAlerts.length ? (
        <Card style={{ border: "1px solid #fed7aa" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: "#fef3c7", color: "#d97706", display: "grid", placeItems: "center" }}>
              <TriangleAlert size={18} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#78350f" }}>Medicines Needing Refill</h2>
              <div style={{ fontSize: 12, color: "#94a3b8" }}>{stockAlerts.length} alert{stockAlerts.length !== 1 ? "s" : ""} require attention</div>
            </div>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {stockAlerts.map((alert, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderRadius: 12, background: "#fffbeb", border: "1px solid #fef3c7" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: "#fef3c7", color: "#d97706", display: "grid", placeItems: "center" }}>
                    <Package size={18} />
                  </div>
                  <div>
                    <strong style={{ fontSize: 14, color: "#0f172a" }}>{alert.medicine_name}</strong>
                    <div style={{ fontSize: 12, color: "#64748b" }}>Patient: {alert.patient_name}</div>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#dc2626" }}>
                    {alert.current_stock} {alert.quantity_unit} remaining
                  </div>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>Threshold: {alert.threshold} · Expected refill: {alert.expected_refill_date || "Unavailable"}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <Card>
          <EmptyState title="No refill alerts">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <CheckCircle2 size={32} style={{ color: "#16a34a" }} />
              All patients have adequate medicine stock levels. No refills needed at this time.
            </div>
          </EmptyState>
        </Card>
      )}
    </div>
  );
}

// ─── CAREGIVER SETTINGS ───────────────────────────────────────────────────────
export function CaregiverSettingsPage() {
  const { user } = useAuth();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Account</div>
        <h1 style={{ margin: "4px 0 4px", fontSize: 24, fontWeight: 800, color: "#0f172a" }}>Settings</h1>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Card>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", marginBottom: 12 }}>Account Information</div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
            <div style={{ width: 56, height: 56, borderRadius: 16, background: "linear-gradient(135deg, #3b82f6, #1d4ed8)", color: "#fff", display: "grid", placeItems: "center", fontSize: 20, fontWeight: 800 }}>
              {user?.full_name?.[0] || "C"}
            </div>
            <div>
              <strong style={{ fontSize: 15, color: "#0f172a" }}>{user?.full_name}</strong>
              <div style={{ fontSize: 12, color: "#64748b" }}>{user?.email}</div>
              <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#eff6ff", color: "#1d4ed8", display: "inline-block", marginTop: 4 }}>Caregiver</span>
            </div>
          </div>
          <Link to="/caregiver/profile" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px", borderRadius: 10, background: "#eff6ff", color: "#1d4ed8", fontSize: 12, fontWeight: 700, textDecoration: "none" }}>
            <UserRound size={14} /> Manage Profile
          </Link>
        </Card>
        <Card>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", marginBottom: 12 }}>Quick Links</div>
          <div style={{ display: "grid", gap: 8 }}>
            {[
              ["View Assigned Patients", "/caregiver/patients", Users],
              ["Medication Schedule", "/caregiver/schedule", CalendarDays],
              ["Adherence Reports", "/caregiver/adherence", BarChart3],
              ["Notifications & Alerts", "/caregiver/notifications", Bell],
            ].map(([label, path, Icon]) => (
              <Link key={path} to={path} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 10, background: "#f8fafc", color: "#0f172a", textDecoration: "none", fontSize: 13, fontWeight: 600 }}>
                <Icon size={16} style={{ color: "#2563eb" }} /> {label}
              </Link>
            ))}
          </div>
        </Card>
      </div>
      <Card>
        <div style={{ fontSize: 12, color: "#64748b", display: "flex", alignItems: "center", gap: 6 }}>
          <ShieldCheck size={14} style={{ color: "#2563eb" }} />
          Patient records accessible to you are strictly limited to authorized assignments managed by your administrator.
        </div>
      </Card>
    </div>
  );
}

// ─── CAREGIVER PROFILE PAGE ───────────────────────────────────────────────────
export function CaregiverProfilePage() {
  const [form, setForm] = useState({ full_name: "", email: "", contact_number: "" });
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    api.get("/caregivers/me")
      .then(({ data }) => {
        setForm({
          full_name: data.user?.full_name || "",
          email: data.user?.email || "",
          contact_number: data.contact_number || data.caregiver?.contact_number || "",
        });
        setPatients(data.assigned_patients || []);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.put("/caregivers/me", form);
      setSuccess("Your profile has been saved.");
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", letterSpacing: 1 }}>Caregiver Space</div>
        <h1 style={{ margin: "4px 0 4px", fontSize: 24, fontWeight: 800, color: "#0f172a" }}>Your Profile</h1>
        <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>Manage your contact information and review authorized patient connections.</p>
      </div>
      <Notice>{error}</Notice>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <Card>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", marginBottom: 16 }}>Personal Details</div>
          <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <Field label="Full name" required maxLength={120} value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} />
            <Field label="Email address" type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
            <Field label="Contact number" type="tel" maxLength={32} value={form.contact_number} onChange={e => setForm({ ...form, contact_number: e.target.value })} />
            <Notice kind="success">{success}</Notice>
            <Button disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
          </form>
        </Card>

        <Card>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#2563eb", textTransform: "uppercase", marginBottom: 16 }}>
            Assigned Patients ({patients.length})
          </div>
          {patients.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {patients.map((person) => (
                <div key={person.patient_id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: "#eff6ff", color: "#1d4ed8", display: "grid", placeItems: "center", fontWeight: 800 }}>
                      {person.full_name?.[0] || "P"}
                    </div>
                    <div>
                      <strong style={{ fontSize: 13, color: "#0f172a" }}>{person.full_name}</strong>
                      <div style={{ fontSize: 11, color: "#64748b" }}>{person.email}</div>
                    </div>
                  </div>
                  <Link to={`/caregiver/patients/${person.patient_id}`} style={{ fontSize: 12, color: "#2563eb", fontWeight: 700, textDecoration: "none" }}>
                    Monitor →
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No assignments yet">
              Patient connections authorized by an administrator will appear here.
            </EmptyState>
          )}
        </Card>
      </div>
    </div>
  );
}
