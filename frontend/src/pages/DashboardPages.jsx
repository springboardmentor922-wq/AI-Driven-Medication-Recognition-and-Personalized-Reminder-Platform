import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity, ArrowRight, BarChart3, Bell, BellOff, Calendar, CalendarDays,
  CheckCircle2, CircleAlert, Clock3, ShieldCheck, TrendingDown, TrendingUp, Volume2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { Button, Card, EmptyState, LoadingState, Notice, PageTitle } from "../components/UI.jsx";
import ProgressRing from "../components/ProgressRing.jsx";
import api, { getErrorMessage } from "../services/api.js";
import { formatMedicineDose } from "../services/medicines.js";
import { playAlarmSound, unlockAlarmSound } from "../services/alarm.js";
import { isFirebaseClientConfigured, registerFirebaseDevice, unregisterFirebaseDevice } from "../services/firebaseMessaging.js";

const AdherenceChart = lazy(() => import("../components/AdherenceChart.jsx"));

export function PatientReportsPage() {
  const [reports, setReports] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState("weekly"); // "daily" | "weekly" | "monthly"

  useEffect(() => {
    api.get("/medicines/reports/adherence")
      .then(({ data }) => setReports(data))
      .catch((requestError) => setError(getErrorMessage(requestError)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  const currentData = reports?.[timeRange] || {
    days: [],
    total_scheduled: 0,
    total_due: 0,
    total_taken: 0,
    total_missed: 0,
    total_pending: 0,
    adherence_percentage: 0,
  };

  const { days, total_scheduled, total_due, total_taken, total_missed, total_pending, adherence_percentage } = currentData;
  const hasDueDoses = total_due > 0;
  const isHighAdherence = hasDueDoses && adherence_percentage >= 80;

  const rangeLabels = {
    daily: "Today's",
    weekly: "Last 7 Days",
    monthly: "Last 30 Days",
  };

  return (
    <div className="reports-page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16, marginBottom: 20 }}>
        <div>
          <span className="eyebrow" style={{ color: "#2563eb", fontWeight: 700 }}>PATIENT ANALYTICS</span>
          <h1 style={{ margin: "4px 0 6px", fontSize: 26, fontWeight: 800, color: "#0f172a" }}>Medication Adherence Reports</h1>
          <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>
            Review your dose consistency across daily, weekly, and monthly tracking intervals.
          </p>
        </div>

        {/* 1. Time Range Selector */}
        <div style={{ display: "flex", background: "#e2e8f0", padding: 3, borderRadius: 10, gap: 2 }}>
          {[
            { id: "daily", label: "Daily (Today)" },
            { id: "weekly", label: "Weekly (7 Days)" },
            { id: "monthly", label: "Monthly (30 Days)" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTimeRange(tab.id)}
              style={{
                border: "none",
                background: timeRange === tab.id ? "#fff" : "transparent",
                color: timeRange === tab.id ? "#0f172a" : "#475569",
                fontWeight: 700,
                fontSize: 12,
                padding: "8px 14px",
                borderRadius: 8,
                cursor: "pointer",
                transition: "all 0.15s",
                boxShadow: timeRange === tab.id ? "0 2px 5px rgba(0,0,0,0.06)" : "none",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <Notice>{error}</Notice>

      {/* 2. Key Metrics Grid */}
      <section className="report-stat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, marginBottom: 20 }}>
        <Card>
          <span className="card-kicker">ADHERENCE RATE</span>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
            <strong className="report-stat-value" style={{ color: isHighAdherence ? "#16a34a" : !hasDueDoses ? "#64748b" : "#dc2626", fontSize: 28, fontWeight: 800 }}>
              {adherence_percentage}%
            </strong>
            {isHighAdherence ? (
              <span style={{ fontSize: 11, color: "#16a34a", fontWeight: 700, display: "flex", alignItems: "center", gap: 2 }}>
                <TrendingUp size={13} /> Good
              </span>
            ) : hasDueDoses ? (
              <span style={{ fontSize: 11, color: "#dc2626", fontWeight: 700, display: "flex", alignItems: "center", gap: 2 }}>
                <TrendingDown size={13} /> Needs Attention
              </span>
            ) : null}
          </div>
          <small style={{ color: "#64748b", fontSize: 11 }}>{total_taken} taken of {total_due} due doses</small>
        </Card>

        <Card>
          <span className="card-kicker">SCHEDULED DOSES</span>
          <strong className="report-stat-value" style={{ fontSize: 28, fontWeight: 800, color: "#0f172a", display: "block", marginTop: 4 }}>
            {total_scheduled}
          </strong>
          <small style={{ color: "#64748b", fontSize: 11 }}>Total doses prescribed in period</small>
        </Card>

        <Card>
          <span className="card-kicker">DOSES TAKEN</span>
          <strong className="report-stat-value" style={{ fontSize: 28, fontWeight: 800, color: "#16a34a", display: "block", marginTop: 4 }}>
            {total_taken}
          </strong>
          <small style={{ color: "#64748b", fontSize: 11 }}>Marked as taken on time</small>
        </Card>

        <Card>
          <span className="card-kicker">DOSES MISSED</span>
          <strong className="report-stat-value" style={{ fontSize: 28, fontWeight: 800, color: "#dc2626", display: "block", marginTop: 4 }}>
            {total_missed}
          </strong>
          <small style={{ color: "#64748b", fontSize: 11 }}>Missed or overdue doses</small>
        </Card>
        <Card>
          <span className="card-kicker">DOSES PENDING</span>
          <strong className="report-stat-value" style={{ fontSize: 28, fontWeight: 800, color: "#d97706", display: "block", marginTop: 4 }}>
            {total_pending}
          </strong>
          <small style={{ color: "#64748b", fontSize: 11 }}>Not yet due or snoozed</small>
        </Card>
      </section>

      {/* 4. Adherence Summary Insights */}
      <Card
        style={{
          padding: "16px 20px",
          borderRadius: 14,
          marginBottom: 20,
          background: total_scheduled === 0 || !hasDueDoses
            ? "#f8fafc"
            : isHighAdherence
              ? "linear-gradient(110deg, #f0fdf4 0%, #ecfdf5 100%)"
              : "linear-gradient(110deg, #fef2f2 0%, #fff7ed 100%)",
          border: total_scheduled === 0 || !hasDueDoses
            ? "1px solid #e2e8f0"
            : isHighAdherence
              ? "1px solid #bbf7d0"
              : "1px solid #fecaca",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              display: "grid",
              placeItems: "center",
              background: isHighAdherence ? "#dcfce7" : "#fee2e2",
              color: isHighAdherence ? "#16a34a" : "#dc2626",
              flexShrink: 0,
            }}
          >
            {isHighAdherence ? <CheckCircle2 size={20} /> : <CircleAlert size={20} />}
          </div>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 700, color: isHighAdherence ? "#14532d" : "#7f1d1d" }}>
              {total_scheduled === 0
                ? "No Scheduled Doses"
                : !hasDueDoses
                  ? "No doses due yet"
                : isHighAdherence
                  ? `Your adherence for this period is ${adherence_percentage}%. Great job!`
                  : `Adherence is currently ${adherence_percentage}%. Action recommended.`}
            </h3>
            <p style={{ margin: 0, fontSize: 12, color: isHighAdherence ? "#166534" : "#991b1b", lineHeight: 1.5 }}>
              {total_scheduled === 0
                ? "Add medicines from your prescription to begin tracking your doses and generate personalized adherence statistics."
                : !hasDueDoses
                  ? "Your recorded doses are upcoming or snoozed. Adherence will be calculated once a dose is due."
                : isHighAdherence
                  ? "You are maintaining high medication consistency. Keeping your adherence above 80% maximizes therapy effectiveness."
                  : `You missed ${total_missed} doses during this period. Missing doses can reduce treatment effectiveness. Review missed doses in your schedule or turn on smart notification reminders to stay on track.`}
            </p>
          </div>
        </div>
      </Card>

      {/* 3. Visual Chart & Breakdown */}
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 18, marginBottom: 20 }}>
        {/* Visual Chart */}
        <Card className="report-chart-card">
          <div className="section-card-heading" style={{ marginBottom: 12 }}>
            <div>
              <span className="card-kicker">CHART VIEW</span>
              <h2 style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 700 }}>
                {rangeLabels[timeRange]} Scheduled vs Taken
              </h2>
            </div>
            <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 11 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#64748b" }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: "#edf1f7" }} /> Scheduled
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#2563eb", fontWeight: 600 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: "#5b84df" }} /> Taken
              </span>
            </div>
          </div>

          <div style={{ height: 240 }}>
            {days.some((day) => day.scheduled > 0) ? (
              <Suspense fallback={<div className="chart-loading">Preparing chart…</div>}>
                <AdherenceChart data={days} />
              </Suspense>
            ) : (
              <EmptyState title="No activity recorded for this period">
                Scheduled doses and confirmations will appear in this timeline.
              </EmptyState>
            )}
          </div>
        </Card>

        {/* Adherence Ring and Details */}
        <Card>
          <div className="section-card-heading" style={{ marginBottom: 14 }}>
            <div>
              <span className="card-kicker">CONSISTENCY SCORE</span>
              <h2 style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 700 }}>Overall Compliance</h2>
            </div>
            <Link className="subtle-link" to="/patient/history">
              Dose History <ArrowRight size={13} />
            </Link>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "10px 0" }}>
            <ProgressRing value={adherence_percentage} size={140} />
            <div style={{ marginTop: 14, textAlign: "center" }}>
              <strong style={{ fontSize: 14, color: "#0f172a" }}>
                {total_taken} of {total_due} due doses taken
              </strong>
              <p style={{ margin: "4px 0 0", fontSize: 12, color: "#64748b" }}>
                {total_missed > 0 ? `${total_missed} missed or unconfirmed` : "Zero missed doses recorded"}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Daily Breakdown Table for Weekly & Monthly */}
      {days.length > 1 && (
        <Card style={{ marginBottom: 24 }}>
          <div className="section-card-heading" style={{ marginBottom: 12 }}>
            <div>
              <span className="card-kicker">ACTIVITY LOG</span>
              <h2 style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 700 }}>Day-by-Day Activity Summary</h2>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Scheduled</th>
                  <th>Taken</th>
                  <th>Missed</th>
                  <th>Daily Adherence</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {days.slice().reverse().map((day) => {
                  const due = day.taken + day.missed;
                  const dayRate = due > 0 ? Math.round((day.taken / due) * 100) : null;
                  return (
                    <tr key={day.date}>
                      <td><strong>{day.label}</strong> ({day.date})</td>
                      <td>{day.scheduled}</td>
                      <td style={{ color: "#16a34a", fontWeight: 600 }}>{day.taken}</td>
                      <td style={{ color: day.missed > 0 ? "#dc2626" : "#64748b" }}>{day.missed}</td>
                      <td>{dayRate !== null ? `${dayRate}%` : "—"}</td>
                      <td>
                        {day.scheduled === 0 ? (
                          <span style={{ fontSize: 10, color: "#94a3b8" }}>No doses</span>
                        ) : dayRate === 100 ? (
                          <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: "#dcfce7", color: "#16a34a" }}>
                            Perfect
                          </span>
                        ) : dayRate >= 70 ? (
                          <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: "#eff6ff", color: "#2563eb" }}>
                            Good
                          </span>
                        ) : (
                          <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: "#fee2e2", color: "#dc2626" }}>
                            Missed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card>
        <div className="section-card-heading" style={{ marginBottom: 12 }}>
          <div><span className="card-kicker">MEDICINE BREAKDOWN</span><h2 style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 700 }}>Adherence by medicine</h2></div>
        </div>
        {currentData.medicines?.length ? <div className="table-wrap"><table>
          <thead><tr><th>Medicine</th><th>Dosage</th><th>Scheduled</th><th>Taken</th><th>Missed</th><th>Adherence</th></tr></thead>
          <tbody>{currentData.medicines.map((medicine) => <tr key={medicine.medicine_id}>
            <td><strong>{medicine.medicine_name}</strong>{medicine.strength && <small style={{ display: "block", color: "#64748b" }}>{medicine.strength}</small>}</td>
            <td>{formatMedicineDose(medicine)}</td><td>{medicine.scheduled}</td>
            <td style={{ color: "#16a34a" }}>{medicine.taken}</td><td style={{ color: medicine.missed ? "#dc2626" : "#64748b" }}>{medicine.missed}</td>
            <td>{medicine.adherence_percentage}%</td>
          </tr>)}</tbody>
        </table></div> : <EmptyState title="No medicine activity in this period">Medicine adherence appears here when there are scheduled doses.</EmptyState>}
      </Card>

      <p className="report-disclaimer">
        <ShieldCheck size={15} /> Reports summarize recorded dose actions in PillSync and are not a replacement for clinical advice from your physician.
      </p>
    </div>
  );
}

export function SettingsPage() {
  const { user } = useAuth();
  const [remindersEnabled, setRemindersEnabled] = useState(() => localStorage.getItem("pillsync_reminders_enabled") !== "false");
  const [permission, setPermission] = useState(() => ("Notification" in window ? Notification.permission : "unsupported"));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [testingPush, setTestingPush] = useState(false);
  const role = user?.role || user?.role_name || "patient";
  const profilePath = role === "caregiver" ? "/caregiver/profile" : "/patient/profile";

  async function toggleReminders(event) {
    const enabled = event.target.checked;
    localStorage.setItem("pillsync_reminders_enabled", String(enabled));
    setRemindersEnabled(enabled);
    setMessage(enabled ? "Medication reminders are enabled on this device." : "Medication reminders are paused on this device.");
    setError("");
    try {
      if (enabled && permission === "granted") await registerFirebaseDevice();
      else if (!enabled) await unregisterFirebaseDevice();
    } catch (pushError) {
      setError(getErrorMessage(pushError, "Could not update Firebase device notifications."));
    }
  }

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setError("This browser does not support desktop notifications.");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === "granted") {
        const pushEnabled = remindersEnabled && await registerFirebaseDevice();
        setError("");
        setMessage(pushEnabled
          ? "Browser and Firebase device notifications are enabled."
          : "Browser notifications are allowed. Keep PillSync open for reminders unless Firebase is configured.");
      } else {
        setError("Notifications were not allowed. You can update this in your browser settings.");
        setMessage("");
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError, "We couldn’t request browser notification permission."));
    }
  }

  async function sendTestPush() {
    setTestingPush(true);
    setError("");
    setMessage("");
    try {
      await registerFirebaseDevice();
      const { data } = await api.post("/notifications/test");
      setMessage(`Firebase test notification sent to ${data.sent} device${data.sent === 1 ? "" : "s"}.`);
    } catch (pushError) {
      setError(getErrorMessage(pushError, "Could not send a Firebase test notification."));
    } finally {
      setTestingPush(false);
    }
  }

  async function testAlarmSound() {
    setError("");
    setMessage("");
    try {
      const unlocked = await unlockAlarmSound();
      if (!unlocked) {
        setError("Audio playback is unsupported or blocked by this browser. Check your browser audio settings.");
        return;
      }
      if (!(await playAlarmSound())) throw new Error("The browser could not start the alarm sound.");
      setMessage("Alarm sound test played. Keep PillSync open in a visible tab to hear due-dose reminders.");
    } catch (soundError) {
      setError(getErrorMessage(soundError, "Could not play the alarm sound. Check your browser audio settings."));
    }
  }

  return (
    <div className="settings-page">
      <PageTitle eyebrow="ACCOUNT PREFERENCES" title="Settings" description="Manage device reminders and your account details." />
      <Notice>{error}</Notice>
      <Notice kind="success">{message}</Notice>
      <Card className="settings-card">
        <div className="settings-icon"><Bell size={20} /></div>
        <div className="settings-content">
          <div>
            <h2>Medication reminders</h2>
            <p>In-app reminders need PillSync open and visible. Configured Firebase push can also notify this device in the background.</p>
          </div>
          <label className="switch settings-switch">
            <input type="checkbox" checked={remindersEnabled} onChange={toggleReminders} />
            <span />
          </label>
        </div>
        <div className="settings-divider" />
        <div className="settings-permission-row">
          <span className={`permission-indicator ${permission === "granted" ? "allowed" : ""}`} />
          <span>Browser permission: <strong>{permission === "unsupported" ? "not supported" : permission}</strong></span>
          {permission !== "granted" && permission !== "unsupported" && (
            <Button variant="secondary" onClick={enableNotifications}>Allow notifications</Button>
          )}
        </div>
        {permission === "granted" && remindersEnabled && (
          <p className="settings-success-note"><CheckCircle2 size={15} /> Browser notifications are allowed and reminders are enabled on this device.</p>
        )}
        {permission === "granted" && remindersEnabled && isFirebaseClientConfigured() && (
          <Button variant="secondary" disabled={testingPush} onClick={sendTestPush}>
            {testingPush ? "Sending test..." : "Send Firebase test notification"}
          </Button>
        )}
        {!remindersEnabled && (
          <p className="settings-muted-note"><BellOff size={15} /> Turning this off only affects reminders on this browser.</p>
        )}
        <div className="settings-divider" />
        <div className="settings-content settings-sound-row">
          <div>
            <h2>Reminder sound</h2>
            <p>Play a sound now to enable and test audio in this browser. Keep PillSync open in a visible tab for due-dose alarms.</p>
          </div>
          <Button variant="secondary" onClick={testAlarmSound}><Volume2 size={16} /> Test alarm sound</Button>
        </div>
      </Card>
      <Card className="settings-card settings-profile-card">
        <div className="settings-icon purple-soft"><ShieldCheck size={20} /></div>
        <div className="settings-content">
          <div>
            <h2>Profile and account</h2>
            <p>Update your contact details and other profile information.</p>
          </div>
          <Link className="button button-secondary" to={profilePath}>Manage profile</Link>
        </div>
      </Card>
      <p className="settings-footnote">Reminder preferences are stored on this device. Firebase push also requires local Firebase configuration; medicine and dose records remain saved to your PillSync account.</p>
    </div>
  );
}
