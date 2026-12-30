import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity, AlarmClock, ArrowRight, BarChart3, Bell, CalendarDays, Check,
  CheckCircle2, CircleAlert, Clock3, FileUp, History, PackageCheck, Pill,
  Plus, Shield, ShieldCheck, Sparkles, UserRound
} from "lucide-react";
import api, { getErrorMessage } from "../services/api.js";
import { formatMedicineDose } from "../services/medicines.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Button, Card, EmptyState, Field, LoadingState, Notice, PageTitle } from "../components/UI.jsx";
import ProgressRing from "../components/ProgressRing.jsx";
import { MedicineFormModal, RefillModal } from "./MedicinePages.jsx";

const todayString = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const AdherenceChart = lazy(() => import("../components/AdherenceChart.jsx"));

const formatTime = (value) => new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const formatDate = (value) => new Date(`${value}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });

const foodLabels = {
  before: "Before food",
  after: "After food",
  with: "With food",
  none: "No food instruction",
};
const frequencyLabels = {
  once_daily: "Once daily",
  twice_daily: "Twice daily",
  three_daily: "Three times daily",
  four_daily: "Four times daily",
  custom: "Custom schedule",
};
const expectedDoseSlots = { once_daily: 1, twice_daily: 2, three_daily: 3, four_daily: 4 };

export function PatientDashboard() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [weeklySummary, setWeeklySummary] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [refillNotifications, setRefillNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyDose, setBusyDose] = useState("");
  const [busyNotification, setBusyNotification] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [refillMed, setRefillMed] = useState(null);
  const [snoozeMenuDose, setSnoozeMenuDose] = useState(null);

  async function loadData() {
    try {
      const [profRes, medRes, schedRes, dashboardRes, historyRes, notificationRes] = await Promise.all([
        api.get("/patients/me"),
        api.get("/medicines"),
        api.get(`/medicines/schedule?date=${todayString()}`),
        api.get("/medicines/dashboard"),
        api.get("/medicines/history?limit=5"),
        api.get("/notifications"),
      ]);
      setProfile(profRes.data);
      setMedicines(medRes.data.items);
      setSchedule(schedRes.data.items);
      setWeeklySummary(dashboardRes.data.weekly_adherence || []);
      setRecentActivity(historyRes.data.items || []);
      setRefillNotifications(notificationRes.data.items || []);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    window.addEventListener("pillsync_dose_updated", loadData);
    window.addEventListener("focus", loadData);
    return () => {
      window.removeEventListener("pillsync_dose_updated", loadData);
      window.removeEventListener("focus", loadData);
    };
  }, []);

  async function recordDose(slot, status, snoozeMinutes = 10) {
    const key = `${slot.medicine_id}-${slot.scheduled_for}`;
    setBusyDose(key);
    setError("");
    setSnoozeMenuDose(null);
    try {
      await api.post(`/medicines/${slot.medicine_id}/doses`, {
        scheduled_for: slot.scheduled_for,
        status,
        snooze_minutes: status === "snoozed" ? snoozeMinutes : undefined,
      });
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyDose("");
    }
  }

  async function markNotificationRead(notificationId) {
    setBusyNotification(notificationId);
    setError("");
    try {
      await api.post(`/notifications/${notificationId}/read`);
      setRefillNotifications((current) => current.map((item) => item.notification_id === notificationId
        ? { ...item, is_read: true }
        : item));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyNotification("");
    }
  }

  if (loading) return <LoadingState />;

  const today = todayString();
  const firstName = user?.full_name?.split(" ")[0] || "there";
  const now = new Date();
  const currentHour = now.getHours();
  const timeGreeting = currentHour < 12 ? "Good morning" : currentHour < 17 ? "Good afternoon" : "Good evening";

  // Calculations
  const totalMedicines = medicines.length;
  const activeMedicines = medicines.filter((m) => m.status === "active");
  const todayScheduled = schedule.length;
  const dosesTaken = schedule.filter((s) => s.status === "taken").length;
  const dosesPending = schedule.filter((s) => s.status === "upcoming" || s.status === "snoozed").length;
  const dosesMissed = schedule.filter((s) => s.status === "missed").length;
  const dosesDue = dosesTaken + dosesMissed;
  const adherencePct = dosesDue > 0 ? Math.round((dosesTaken / dosesDue) * 100) : 0;
  const lowStockMeds = activeMedicines.filter((medicine) => medicine.stock_status !== "sufficient");

  // Identify next dose
  const upcomingSlots = schedule.filter((s) => s.status === "upcoming" || s.status === "snoozed");
  const nextDose = upcomingSlots.length > 0 ? upcomingSlots[0] : null;

  // Check if next dose is due now
  const nextDoseTime = nextDose ? new Date(nextDose.scheduled_for) : null;
  const isDueNow = nextDoseTime ? nextDoseTime <= now : false;

  return (
    <div className="medication-page patient-dashboard">
      <Notice>{error}</Notice>
      {profile && (!profile.date_of_birth || !profile.contact_number) && (
        <Card className="profile-completion-callout">
          <div>
            <span className="card-kicker">GETTING STARTED</span>
            <h2>Complete your patient profile</h2>
            <p>Add your date of birth and contact number so your account information is ready for your care team.</p>
          </div>
          <Link className="button button-secondary" to="/patient/profile">
            <UserRound size={15} /> Complete profile
          </Link>
        </Card>
      )}

      {/* A. Welcome & Greeting Section */}
      <section className="medication-welcome patient-welcome-card">
        <div className="welcome-copy" style={{ maxWidth: "60%" }}>
          <span className="welcome-label" style={{ color: "#8ec4f9", letterSpacing: "1px" }}>
            <span className="welcome-label-dot" style={{ background: "#4ade80" }} /> {formatDate(today)}
          </span>
          <h1 style={{ color: "#fff", fontSize: 28, margin: "10px 0 6px" }}>{timeGreeting}, {firstName}!</h1>
          <p style={{ color: "#cbd5e1", fontSize: 13, lineHeight: 1.6 }}>
            {totalMedicines === 0
              ? "Welcome to PillSync! Let's get your personalized medication schedule set up."
              : todayScheduled === 0
              ? "You have no doses scheduled for today. Your care plan is up to date."
              : dosesPending === 0 && dosesMissed === 0
              ? `Great job! All ${todayScheduled} scheduled doses for today have been completed.`
              : `You have ${todayScheduled} doses scheduled today (${dosesTaken} completed, ${dosesPending} pending, ${dosesMissed} missed).`}
          </p>
          <div className="welcome-actions" style={{ marginTop: 18 }}>
            <Button onClick={() => setShowAddModal(true)} style={{ background: "#3b82f6", color: "#fff", border: "none" }}>
              <Plus size={16} /> Add Medicine
            </Button>
            <Link to="/patient/schedule" className="button button-welcome-quiet" style={{ color: "#e2e8f0" }}>
              <CalendarDays size={15} /> View Schedule
            </Link>
          </div>
        </div>

        <div className="welcome-illustration" style={{ display: "flex", alignItems: "center", justifyContent: "center", opacity: 0.9 }}>
          <div style={{ textAlign: "center", padding: "16px 24px", background: "rgba(255,255,255,0.08)", borderRadius: 16, border: "1px solid rgba(255,255,255,0.15)" }}>
            <span style={{ fontSize: 11, color: "#93c5fd", textTransform: "uppercase", letterSpacing: 1, fontWeight: 700 }}>Today's Adherence</span>
            <div style={{ fontSize: 32, fontWeight: 800, color: "#fff", margin: "4px 0" }}>{adherencePct}%</div>
            <span style={{ fontSize: 11, color: "#cbd5e1" }}>{dosesTaken} of {dosesDue} due doses</span>
          </div>
        </div>
      </section>

      {/* Onboarding State if 0 Medicines */}
      {totalMedicines === 0 ? (
        <Card style={{ textAlign: "center", padding: "48px 24px", borderRadius: 20, marginBottom: 28, border: "2px dashed #cbd5e1", background: "#f8fafc" }}>
          <div style={{ width: 68, height: 68, borderRadius: "50%", background: "#e0f2fe", color: "#0284c7", display: "grid", placeItems: "center", margin: "0 auto 16px" }}>
            <Pill size={34} />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: "#0f172a", margin: "0 0 8px" }}>Get Started with PillSync</h2>
          <p style={{ color: "#64748b", maxWidth: 480, margin: "0 auto 20px", fontSize: 13, lineHeight: 1.6 }}>
            Add your first medicine from your prescription. PillSync will automatically generate your daily schedule, configure smart reminders, calculate adherence, and track remaining stock.
          </p>
          <Button onClick={() => setShowAddModal(true)} style={{ minHeight: 46, padding: "0 24px", fontSize: 14 }}>
            <Plus size={18} /> Add Your First Medicine
          </Button>
        </Card>
      ) : (
        <>
          {/* B. Summary Metric Cards (5 Cards) */}
          <section className="metric-grid" style={{ gridTemplateColumns: "repeat(5, 1fr)", gap: 12, marginBottom: 24 }}>
            <Card className="metric-card">
              <span className="metric-icon blue"><Pill size={18} /></span>
              <span className="metric-label">Total Medicines</span>
              <strong className="metric-value">{totalMedicines}</strong>
              <span className="metric-note">{activeMedicines.length} active</span>
            </Card>
            <Card className="metric-card">
              <span className="metric-icon teal"><CalendarDays size={18} /></span>
              <span className="metric-label">Today's Doses</span>
              <strong className="metric-value">{todayScheduled}</strong>
              <span className="metric-note">Scheduled today</span>
            </Card>
            <Card className="metric-card">
              <span className="metric-icon green" style={{ background: "#f0fff4", color: "#22c55e" }}><CheckCircle2 size={18} /></span>
              <span className="metric-label">Doses Taken</span>
              <strong className="metric-value" style={{ color: "#16a34a" }}>{dosesTaken}</strong>
              <span className="metric-note">Confirmed taken</span>
            </Card>
            <Card className="metric-card">
              <span className="metric-icon amber" style={{ background: "#fffbeb", color: "#f59e0b" }}><Clock3 size={18} /></span>
              <span className="metric-label">Doses Pending</span>
              <strong className="metric-value" style={{ color: "#d97706" }}>{dosesPending}</strong>
              <span className="metric-note">Awaiting confirmation</span>
            </Card>
            <Card className="metric-card">
              <span className="metric-icon red" style={{ background: "#fef2f2", color: "#ef4444" }}><CircleAlert size={18} /></span>
              <span className="metric-label">Doses Missed</span>
              <strong className="metric-value" style={{ color: "#dc2626" }}>{dosesMissed}</strong>
              <span className="metric-note">Overdue / missed</span>
            </Card>
          </section>

          {/* C. NEXT MEDICINE SPOTLIGHT SECTION */}
          {nextDose && (
            <Card className={`patient-next-dose-card ${isDueNow ? "dose-due" : ""}`}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14 }}>
                <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
                  <div style={{ width: 54, height: 54, borderRadius: 16, background: isDueNow ? "#fef3c7" : "#dbeafe", color: isDueNow ? "#b45309" : "#1d4ed8", display: "grid", placeItems: "center", flexShrink: 0 }}>
                    {isDueNow ? <Bell size={26} className="animate-pulse" /> : <Clock3 size={26} />}
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className="card-kicker" style={{ color: isDueNow ? "#b45309" : "#2563eb", fontWeight: 700 }}>
                        {isDueNow ? "🔔 DOSE DUE NOW" : "UPCOMING NEXT DOSE"}
                      </span>
                      {nextDose.status === "snoozed" && (
                        <span style={{ background: "#e0e7ff", color: "#4338ca", fontSize: 10, padding: "2px 8px", borderRadius: 10, fontWeight: 700 }}>
                          Snoozed
                        </span>
                      )}
                    </div>
                    <h2 style={{ fontSize: 20, fontWeight: 800, color: "#0f172a", margin: "4px 0 2px" }}>
                      {nextDose.name} {nextDose.strength && <span style={{ fontSize: 15, fontWeight: 600, color: "#64748b" }}>({nextDose.strength})</span>}
                    </h2>
                    <p style={{ margin: 0, fontSize: 12, color: "#475569" }}>
                      <strong>Take: {formatMedicineDose(nextDose)}</strong> · Scheduled for <strong>{formatTime(nextDose.scheduled_for)}</strong>
                      {nextDose.food_instruction && nextDose.food_instruction !== "none" && ` · ${foodLabels[nextDose.food_instruction] || nextDose.food_instruction}`}
                    </p>
                  </div>
                </div>

                {/* Next Dose Functional Actions */}
                <div style={{ display: "flex", alignItems: "center", gap: 10, position: "relative" }}>
                  <Button
                    onClick={() => recordDose(nextDose, "taken")}
                    disabled={busyDose === `${nextDose.medicine_id}-${nextDose.scheduled_for}`}
                    style={{ background: "#16a34a", color: "#fff", border: "none", minHeight: 42, padding: "0 18px", fontSize: 13, fontWeight: 700 }}
                  >
                    <Check size={16} /> I Have Taken This Medicine
                  </Button>

                  <div style={{ position: "relative" }}>
                    <Button
                      variant="secondary"
                      onClick={() => setSnoozeMenuDose(snoozeMenuDose ? null : nextDose)}
                      disabled={busyDose === `${nextDose.medicine_id}-${nextDose.scheduled_for}`}
                      style={{ minHeight: 42, padding: "0 14px", fontSize: 12 }}
                    >
                      <AlarmClock size={15} /> Remind Me Later
                    </Button>

                    {/* Snooze Options Menu */}
                    {snoozeMenuDose && (
                      <div style={{ position: "absolute", top: "100%", right: 0, marginTop: 6, zIndex: 20, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, boxShadow: "0 10px 25px rgba(0,0,0,0.1)", padding: 6, minWidth: 160 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: "#64748b", padding: "6px 10px", textTransform: "uppercase" }}>Snooze for:</div>
                        {[10, 15, 30, 60].map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => recordDose(nextDose, "snoozed", mins)}
                            style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 10px", fontSize: 12, border: "none", background: "none", cursor: "pointer", borderRadius: 6, color: "#1e293b" }}
                            onMouseEnter={(e) => e.target.style.background = "#f1f5f9"}
                            onMouseLeave={(e) => e.target.style.background = "none"}
                          >
                            ⏰ {mins} minutes
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* D & E. Two Column Grid: Today's Schedule & Adherence */}
          <div className="patient-plan-grid" style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 18, marginBottom: 24 }}>
            {/* D. TODAY'S MEDICATION SCHEDULE */}
            <Card>
              <div className="section-card-heading" style={{ marginBottom: 14 }}>
                <div>
                  <span className="card-kicker">CHRONOLOGICAL TIMELINE</span>
                  <h2>Today's Medication Schedule</h2>
                </div>
                <Link to="/patient/schedule" className="subtle-link">Full Schedule <ArrowRight size={13} /></Link>
              </div>

              {schedule.length ? (
                <div style={{ display: "grid", gap: 10 }}>
                  {schedule.map((slot) => {
                    const isTaken = slot.status === "taken";
                    const isMissed = slot.status === "missed";
                    const isSnoozed = slot.status === "snoozed";
                    const slotKey = `${slot.medicine_id}-${slot.scheduled_for}`;
                    const isBusy = busyDose === slotKey;

                    return (
                      <div
                        key={slotKey}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "68px 1fr auto",
                          alignItems: "center",
                          gap: 12,
                          padding: "12px 14px",
                          borderRadius: 12,
                          border: "1px solid #f1f5f9",
                          background: isTaken ? "#f8fafc" : "#fff",
                          opacity: isTaken ? 0.85 : 1,
                        }}
                      >
                        <div style={{ textAlign: "center", padding: "6px 8px", borderRadius: 8, background: isTaken ? "#e2e8f0" : "#eff6ff", color: isTaken ? "#64748b" : "#2563eb", fontWeight: 700, fontSize: 12 }}>
                          {formatTime(slot.scheduled_for)}
                        </div>

                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <strong style={{ fontSize: 13, color: isTaken ? "#64748b" : "#0f172a", textDecoration: isTaken ? "line-through" : "none" }}>
                              {slot.name}
                            </strong>
                            <span style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: "2px 7px",
                              borderRadius: 10,
                              background: isTaken ? "#dcfce7" : isMissed ? "#fee2e2" : isSnoozed ? "#ede9fe" : "#dbeafe",
                              color: isTaken ? "#15803d" : isMissed ? "#b91c1c" : isSnoozed ? "#6d28d9" : "#1d4ed8",
                              textTransform: "capitalize",
                            }}>
                              {slot.status}
                            </span>
                          </div>
                          <small style={{ color: "#64748b", fontSize: 11 }}>
                            {formatMedicineDose(slot)} {slot.food_instruction && slot.food_instruction !== "none" && `· ${foodLabels[slot.food_instruction] || slot.food_instruction}`}
                          </small>
                        </div>

                        <div>
                          {slot.status !== "taken" ? (
                            <Button
                              onClick={() => recordDose(slot, "taken")}
                              disabled={isBusy}
                              style={{ minHeight: 32, padding: "0 10px", fontSize: 11, background: "#16a34a" }}
                            >
                              <Check size={13} /> {isBusy ? "Saving…" : "Take"}
                            </Button>
                          ) : (
                            <span style={{ color: "#16a34a", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
                              <CheckCircle2 size={15} /> Taken
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState title="No doses scheduled for today">
                  Medicines configured with active schedules will appear here.
                </EmptyState>
              )}
            </Card>

            {/* E. MEDICATION ADHERENCE PROGRESS */}
            <Card>
              <div className="section-card-heading" style={{ marginBottom: 14 }}>
                <div>
                  <span className="card-kicker">ADHERENCE TRACKING</span>
                  <h2>Today's Adherence</h2>
                </div>
                <Link to="/patient/reports" className="subtle-link">Reports <ArrowRight size={13} /></Link>
              </div>

              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 0" }}>
                <ProgressRing value={adherencePct} size={130} />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, width: "100%", marginTop: 18, textAlign: "center", borderTop: "1px solid #f1f5f9", paddingTop: 14 }}>
                  <div>
                    <span style={{ fontSize: 10, color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>Scheduled</span>
                    <strong style={{ display: "block", fontSize: 18, color: "#0f172a" }}>{todayScheduled}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: 10, color: "#16a34a", textTransform: "uppercase", fontWeight: 700 }}>Taken</span>
                    <strong style={{ display: "block", fontSize: 18, color: "#16a34a" }}>{dosesTaken}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: 10, color: "#dc2626", textTransform: "uppercase", fontWeight: 700 }}>Missed</span>
                    <strong style={{ display: "block", fontSize: 18, color: "#dc2626" }}>{dosesMissed}</strong>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* F. MEDICINE STOCK & REFILL SECTION */}
          <Card style={{ marginBottom: 24 }}>
            <div className="section-card-heading" style={{ marginBottom: 14 }}>
              <div>
                <span className="card-kicker">INVENTORY & REFILLS</span>
                <h2>Medicine Stock Status</h2>
              </div>
              <Link to="/patient/refills" className="subtle-link">Manage Stock <ArrowRight size={13} /></Link>
            </div>

            {lowStockMeds.length > 0 && (
              <div style={{ background: "#fff5f5", border: "1px solid #fed7d7", borderRadius: 10, padding: "10px 14px", marginBottom: 14, display: "flex", alignItems: "center", gap: 10 }}>
                <CircleAlert size={18} style={{ color: "#e53e3e" }} />
                <span style={{ fontSize: 12, color: "#9b2c2c", fontWeight: 600 }}>
                  Low stock alert: {lowStockMeds.map((m) => m.name).join(", ")} {lowStockMeds.length === 1 ? "is" : "are"} running low!
                </span>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>
              {activeMedicines.map((m) => {
                  const isLow = m.stock_status !== "sufficient";
                  const daysRemaining = m.estimated_remaining_days;
                const pct = m.initial_quantity > 0 ? Math.min(100, Math.round((m.current_stock / m.initial_quantity) * 100)) : 0;

                return (
                  <div key={m.medicine_id} style={{ padding: "14px", borderRadius: 12, border: `1px solid ${isLow ? "#fecaca" : "#e2e8f0"}`, background: isLow ? "#fffaf0" : "#fff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: 13, color: "#0f172a" }}>{m.name}</strong>
                      <small style={{ display: "block", color: "#64748b", fontSize: 11 }}>{formatMedicineDose(m)} · {m.medicine_type}</small>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 8, background: isLow ? "#fee2e2" : "#f1f5f9", color: isLow ? "#dc2626" : "#475569" }}>
                        {m.stock_status === "refill_required" ? "Refill Required" : isLow ? "Low Stock" : "Sufficient"}
                      </span>
                    </div>
                    <div style={{ margin: "8px 0 6px", display: "flex", justifyContent: "space-between", fontSize: 11, color: "#64748b" }}>
                      <span>Remaining: <strong>{m.current_stock} {m.quantity_unit}</strong></span>
                      <span>Est: <strong>{typeof daysRemaining === "number" ? `${daysRemaining} days` : "Unavailable"}</strong></span>
                    </div>
                    <small style={{ display: "block", marginBottom: 9, color: "#64748b", fontSize: 10 }}>
                      Refill by {m.expected_refill_date || "Unavailable"} · Runs out {m.expected_depletion_date || "Unavailable"}
                    </small>
                    <div style={{ height: 6, background: "#f1f5f9", borderRadius: 3, overflow: "hidden", marginBottom: 10 }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: isLow ? "#ef4444" : "#3b82f6", borderRadius: 3 }} />
                    </div>
                    <Button variant="secondary" style={{ width: "100%", minHeight: 30, fontSize: 11 }} onClick={() => setRefillMed(m)}>
                      <PackageCheck size={13} /> Refill Stock
                    </Button>
                  </div>
                );
              })}
            </div>
          </Card>

          <section className="patient-plan-grid" style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 18, marginBottom: 24 }}>
            <Card>
              <div className="section-card-heading" style={{ marginBottom: 14 }}>
                <div><span className="card-kicker">PRESCRIPTION REVIEW</span><h2>Dosage analysis</h2></div>
                <Link to="/patient/medicines" className="subtle-link">Edit details <ArrowRight size={13} /></Link>
              </div>
              {activeMedicines.length ? <div style={{ display: "grid", gap: 10 }}>
                {activeMedicines.map((medicine) => {
                  const slots = medicine.timing_slots || [];
                  const expectedCount = expectedDoseSlots[medicine.frequency];
                  const issues = [];
                  if (!medicine.dosage_amount || !medicine.dosage_unit) issues.push("Dosage amount or unit is incomplete.");
                  if (!slots.length) issues.push("No exact dose times are recorded.");
                  if (expectedCount && slots.length !== expectedCount) issues.push("Scheduled times do not match the recorded frequency.");
                  const dailyUse = Number(medicine.units_per_dose) * slots.length;
                  return <article key={medicine.medicine_id} style={{ padding: 12, border: `1px solid ${issues.length ? "#fed7aa" : "#e8eef5"}`, borderRadius: 10, background: issues.length ? "#fffaf5" : "#fff" }}>
                    <strong style={{ color: "#1e293b", fontSize: 12 }}>{medicine.name}</strong>
                    <p style={{ margin: "5px 0", color: "#64748b", fontSize: 11 }}>
                      Prescribed: {formatMedicineDose(medicine) || "Not recorded"} · {frequencyLabels[medicine.frequency] || "Frequency not recorded"}
                    </p>
                    <small style={{ display: "block", color: "#64748b", fontSize: 10 }}>
                      Times: {slots.length ? slots.map((slot) => `${slot.period} ${slot.time.slice(0, 5)}`).join(", ") : "Not recorded"}
                    </small>
                    <small style={{ display: "block", marginTop: 4, color: "#64748b", fontSize: 10 }}>
                      Recorded daily use: {Number.isFinite(dailyUse) ? `${dailyUse} ${medicine.quantity_unit}/day` : "Unavailable"}
                      {medicine.food_instruction && medicine.food_instruction !== "none" ? ` · ${foodLabels[medicine.food_instruction] || medicine.food_instruction}` : ""}
                    </small>
                    {issues.length > 0 && <small style={{ display: "block", marginTop: 6, color: "#9a5b14", fontSize: 10 }}>{issues.join(" ")} Confirm details with your healthcare professional.</small>}
                  </article>;
                })}
              </div> : <EmptyState title="No prescribed dosage details">Add medicines from your verified prescription to review the recorded schedule.</EmptyState>}
              <p style={{ margin: "12px 0 0", color: "#64748b", fontSize: 10 }}>
                This section checks recorded fields only. It does not prescribe or recommend dose changes; ask your healthcare professional about unclear or conflicting instructions.
              </p>
            </Card>
            <Card>
              <div className="section-card-heading" style={{ marginBottom: 14 }}>
                <div><span className="card-kicker">STOCK UPDATES</span><h2>Refill alerts</h2></div>
                <Link to="/patient/refills" className="subtle-link">Manage refills <ArrowRight size={13} /></Link>
              </div>
              {refillNotifications.length ? <div style={{ display: "grid", gap: 9 }}>
                {refillNotifications.map((notification) => <article key={notification.notification_id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: 11, border: `1px solid ${notification.is_read ? "#e8eef5" : "#fed7aa"}`, borderRadius: 10, background: notification.is_read ? "#fff" : "#fffaf5" }}>
                  <CircleAlert size={16} color="#c47c50" />
                  <div style={{ flex: 1 }}>
                    <strong style={{ display: "block", color: "#1e293b", fontSize: 11 }}>{notification.medicine_name} · {notification.remaining_quantity} {notification.quantity_unit} left</strong>
                    <small style={{ display: "block", marginTop: 4, color: "#64748b", fontSize: 10 }}>{notification.message}</small>
                    <small style={{ display: "block", marginTop: 3, color: "#64748b", fontSize: 10 }}>Expected refill: {notification.expected_refill_date || "Unavailable"}</small>
                  </div>
                  {notification.is_read
                    ? <span style={{ color: "#64748b", fontSize: 9 }}>Read</span>
                    : <Button variant="quiet" disabled={busyNotification === notification.notification_id} onClick={() => markNotificationRead(notification.notification_id)}>{busyNotification === notification.notification_id ? "Saving…" : "Mark read"}</Button>}
                </article>)}
              </div> : <EmptyState title="No refill alerts">Stock alerts appear here when the recorded supply approaches its refill threshold.</EmptyState>}
            </Card>
          </section>

          <div className="patient-dashboard-insights">
            <Card>
              <div className="section-card-heading">
                <div><span className="card-kicker">LAST 7 DAYS</span><h2>Weekly medication summary</h2></div>
                <Link to="/patient/reports" className="subtle-link">View reports <ArrowRight size={13} /></Link>
              </div>
              {weeklySummary.some((day) => day.scheduled > 0) ? (
                <div style={{ height: 220 }}>
                  <Suspense fallback={<div className="chart-loading">Preparing chart…</div>}>
                    <AdherenceChart data={weeklySummary} />
                  </Suspense>
                </div>
              ) : <EmptyState title="No weekly doses yet">Your medication summary appears here after adding an active schedule.</EmptyState>}
            </Card>
            <Card>
              <div className="section-card-heading">
                <div><span className="card-kicker">LATEST DOSE ACTIONS</span><h2>Recent medication activity</h2></div>
                <Link to="/patient/history" className="subtle-link">Full history <ArrowRight size={13} /></Link>
              </div>
              {recentActivity.length ? <div className="patient-recent-activity">
                {recentActivity.map((item) => (
                  <div className="patient-recent-row" key={item.dose_id}>
                    <span className={`dose-indicator ${item.status}`} />
                    <span><strong>{item.medicine_name}</strong><small>{formatMedicineDose(item)} · {new Date(item.scheduled_for).toLocaleString()}</small></span>
                    <span className={`timeline-status ${item.status}`}>{item.status}</span>
                  </div>
                ))}
              </div> : <EmptyState title="No recent dose activity">Dose confirmations and snoozes will appear here.</EmptyState>}
            </Card>
          </div>

          {/* G. QUICK ACTIONS PANEL */}
          <section style={{ marginBottom: 24 }}>
            <span className="card-kicker">ACTIONS & TOOLS</span>
            <div className="patient-quick-actions-grid" style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12, marginTop: 8 }}>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 10px", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, cursor: "pointer", transition: "all 0.15s" }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = "#93c5fd"}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = "#e2e8f0"}
              >
                <div style={{ width: 38, height: 38, borderRadius: 10, background: "#eff6ff", color: "#2563eb", display: "grid", placeItems: "center" }}>
                  <Plus size={18} />
                </div>
                <strong style={{ fontSize: 12, color: "#1e293b" }}>Add Medicine</strong>
              </button>

              <Link
                to="/patient/schedule"
                style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 10px", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, textDecoration: "none", transition: "all 0.15s" }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = "#93c5fd"}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = "#e2e8f0"}
              >
                <div style={{ width: 38, height: 38, borderRadius: 10, background: "#f0fdf4", color: "#16a34a", display: "grid", placeItems: "center" }}>
                  <CalendarDays size={18} />
                </div>
                <strong style={{ fontSize: 12, color: "#1e293b" }}>View Schedule</strong>
              </Link>

              <Link
                to="/patient/medicines?upload=1"
                style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 10px", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, textDecoration: "none", transition: "all 0.15s" }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = "#93c5fd"}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = "#e2e8f0"}
              >
                <div style={{ width: 38, height: 38, borderRadius: 10, background: "#faf5ff", color: "#9333ea", display: "grid", placeItems: "center" }}>
                  <FileUp size={18} />
                </div>
                <strong style={{ fontSize: 12, color: "#1e293b" }}>Scan file</strong>
              </Link>

              <Link
                to="/patient/history"
                style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 10px", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, textDecoration: "none", transition: "all 0.15s" }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = "#93c5fd"}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = "#e2e8f0"}
              >
                <div style={{ width: 38, height: 38, borderRadius: 10, background: "#fff7ed", color: "#ea580c", display: "grid", placeItems: "center" }}>
                  <History size={18} />
                </div>
                <strong style={{ fontSize: 12, color: "#1e293b" }}>Dose History</strong>
              </Link>

              <Link
                to="/patient/reports"
                style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 10px", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, textDecoration: "none", transition: "all 0.15s" }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = "#93c5fd"}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = "#e2e8f0"}
              >
                <div style={{ width: 38, height: 38, borderRadius: 10, background: "#f0fdfa", color: "#0d9488", display: "grid", placeItems: "center" }}>
                  <BarChart3 size={18} />
                </div>
                <strong style={{ fontSize: 12, color: "#1e293b" }}>Adherence Reports</strong>
              </Link>
            </div>
          </section>
        </>
      )}

      {/* Modals */}
      {showAddModal && (
        <MedicineFormModal
          onClose={() => setShowAddModal(false)}
          onSaved={() => {
            setShowAddModal(false);
            loadData();
          }}
        />
      )}

      {refillMed && (
        <RefillModal
          medicine={refillMed}
          onClose={() => setRefillMed(null)}
          onRefilled={() => loadData()}
        />
      )}
    </div>
  );
}

export function PatientProfilePage() {
  const [form, setForm] = useState({ full_name: "", email: "", date_of_birth: "", contact_number: "", health_conditions: [] });
  const [condition, setCondition] = useState({ condition_name: "", description: "" });
  const [caregivers, setCaregivers] = useState([]); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [success, setSuccess] = useState("");
  useEffect(() => { api.get("/patients/me").then(({ data }) => { setForm({ full_name: data.user?.full_name || "", email: data.user?.email || "", date_of_birth: data.date_of_birth || data.patient?.date_of_birth || "", contact_number: data.contact_number || data.patient?.contact_number || "", health_conditions: data.health_conditions || [] }); setCaregivers(data.caregivers || []); }).catch((err) => setError(getErrorMessage(err))).finally(() => setLoading(false)); }, []);
  function addCondition() { if (!condition.condition_name.trim()) return; setForm({ ...form, health_conditions: [...form.health_conditions, { ...condition, condition_name: condition.condition_name.trim() }] }); setCondition({ condition_name: "", description: "" }); }
  async function save(event) { event.preventDefault(); setError(""); setSuccess(""); setBusy(true); try { const { data } = await api.put("/patients/me", { ...form, date_of_birth: form.date_of_birth || null }); setForm((current) => ({ ...current, ...data, date_of_birth: data.date_of_birth || "", contact_number: data.contact_number || "", health_conditions: data.health_conditions || current.health_conditions })); setSuccess("Your profile has been saved."); } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); } }
  if (loading) return <LoadingState />;
  return <><PageTitle eyebrow="PATIENT SPACE" title="Your profile" description="Keep your personal and basic health information up to date." /><form className="profile-layout" onSubmit={save}><Card><div className="card-kicker">PERSONAL DETAILS</div><div className="form-grid"><Field label="Full name" required maxLength={120} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /><Field label="Email address" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /><Field label="Date of birth" type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /><Field label="Contact number" type="tel" maxLength={32} value={form.contact_number} onChange={(e) => setForm({ ...form, contact_number: e.target.value })} /></div><div className="card-kicker section-gap">BASIC HEALTH CONDITIONS</div><p className="muted">Optional profile information. This is not a medical record or a substitute for clinical advice.</p>{form.health_conditions.map((item, index) => <div className="condition-row" key={`${item.condition_id || item.condition_name}-${index}`}><div><strong>{item.condition_name}</strong>{item.description && <small>{item.description}</small>}</div><button type="button" className="remove-button" aria-label={`Remove ${item.condition_name}`} onClick={() => setForm({ ...form, health_conditions: form.health_conditions.filter((_, i) => i !== index) })}>×</button></div>)}<div className="condition-add"><Field label="Condition name" value={condition.condition_name} onChange={(e) => setCondition({ ...condition, condition_name: e.target.value })} placeholder="e.g. Seasonal allergies" /><Field label="Description (optional)" value={condition.description} onChange={(e) => setCondition({ ...condition, description: e.target.value })} placeholder="Brief note" /><Button type="button" variant="secondary" onClick={addCondition}>Add</Button></div><Notice>{error}</Notice><Notice kind="success">{success}</Notice><div className="form-actions"><Button disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button></div></Card><Card><div className="card-kicker">AUTHORIZED CAREGIVERS</div><p className="muted">Caregivers assigned to your profile by an administrator.</p>{caregivers.length ? caregivers.map((person) => <div className="person-row" key={person.caregiver_id}><span className="avatar avatar-soft">{person.full_name?.[0] || "C"}</span><div><strong>{person.full_name}</strong><small>{person.email}{person.contact_number ? ` · ${person.contact_number}` : ""}</small></div></div>) : <EmptyState title="No caregivers yet">Authorized connections appear here once assigned.</EmptyState>}</Card></form></>;
}

export function AssignedPatientPage() {
  const [patient, setPatient] = useState(null); const [error, setError] = useState("");
  const id = window.location.pathname.split("/").pop();
  useEffect(() => { api.get(`/caregivers/assigned-patients/${encodeURIComponent(id)}`).then(({ data }) => setPatient(data)).catch((err) => setError(getErrorMessage(err, "This patient is unavailable or not assigned to you."))); }, [id]);
  return <><PageTitle eyebrow="AUTHORIZED PATIENT VIEW" title={patient?.user?.full_name || patient?.full_name || "Patient profile"} description="Information shared through your current caregiver assignment." /><Notice>{error}</Notice>{patient && <div className="dashboard-grid"><Card><div className="card-kicker">PROFILE DETAILS</div><p><strong>Email</strong><br />{patient.user?.email || patient.email || "—"}</p><p><strong>Date of birth</strong><br />{patient.date_of_birth || "—"}</p><p><strong>Contact number</strong><br />{patient.contact_number || "—"}</p></Card><Card><div className="card-kicker">BASIC HEALTH CONDITIONS</div>{patient.health_conditions?.length ? patient.health_conditions.map((item) => <div className="condition-row" key={item.condition_id}><div><strong>{item.condition_name}</strong><small>{item.description}</small></div></div>) : <EmptyState title="No conditions shared">No basic health conditions are listed.</EmptyState>}</Card></div>}<Link className="inline-link" to="/caregiver">← Back to assigned patients</Link></>;
}