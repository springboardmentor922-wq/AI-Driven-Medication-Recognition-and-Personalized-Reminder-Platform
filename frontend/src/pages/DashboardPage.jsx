import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import api from "../api";
import { loadAccessiblePatients } from "../api/patients";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";
import AdminDashboard from "./AdminDashboard";
import CaregiverDashboard from "./CaregiverDashboard";

const metricCards = [
  ["Total Medicines", "total_medicines", "capsule", "/medicines", "metric-blue"],
  ["Today's Reminders", "reminders_today", "calendar", "/reminders", "metric-mint"],
  ["Taken Today", "taken_today", "check", "/history", "metric-green"],
  ["Missed Today", "missed_today", "close", "/reminders", "metric-coral"],
];

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function weeklyAdherence(logs, now = new Date()) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index);
    return {
      date,
      key: localDateKey(date),
      label: date.toLocaleDateString(undefined, { weekday: "short" }),
      taken: 0,
      missed: 0,
    };
  });
  const dayByKey = new Map(days.map((day) => [day.key, day]));

  logs.forEach((log) => {
    if (!["taken", "missed"].includes(log.status)) return;
    const scheduledDate = new Date(log.scheduled_for);
    if (Number.isNaN(scheduledDate.getTime())) return;
    const day = dayByKey.get(localDateKey(scheduledDate));
    if (day) day[log.status] += 1;
  });

  return days.map((day) => {
    const recorded = day.taken + day.missed;
    return {
      ...day,
      recorded,
      adherence: recorded ? Math.round((day.taken / recorded) * 100) : null,
    };
  });
}

function greetingForHour(hour) {
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function frequencyForMedicine(medicineId, schedules) {
  const active = schedules.filter(
    (schedule) => schedule.medicine_id === medicineId && schedule.is_active,
  );
  if (!active.length) return "No active schedule";

  const dosesPerDay = new Map();
  active.forEach((schedule) => {
    schedule.days_of_week.forEach((day) => {
      dosesPerDay.set(day, (dosesPerDay.get(day) || 0) + 1);
    });
  });
  const maxDosesPerDay = Math.max(...dosesPerDay.values());
  if (dosesPerDay.size === 7) {
    return maxDosesPerDay === 1 ? "Once daily" : `${maxDosesPerDay} times daily`;
  }
  return `${dosesPerDay.size} days / week`;
}

function MetricCard({ label, value, icon, to, color }) {
  return (
    <Link className={`dashboard-stat-card ${color}`} to={to}>
      <span className="dashboard-stat-icon"><Icon name={icon} size={25} /></span>
      <span className="dashboard-stat-copy">
        <span>{label}</span>
        <strong>{value}</strong>
      </span>
      <span className="dashboard-stat-arrow"><Icon name="chevron" size={16} /></span>
    </Link>
  );
}

function WelcomeArtwork() {
  return (
    <svg
      className="welcome-artwork"
      viewBox="0 0 520 180"
      role="img"
      aria-label="Healthcare illustration"
    >
      <defs>
        <linearGradient id="heart-line" x1="0" x2="1">
          <stop offset="0" stopColor="#239bff" />
          <stop offset="1" stopColor="#36c8d7" />
        </linearGradient>
        <linearGradient id="bottle-fill" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d7f0ff" />
        </linearGradient>
      </defs>
      <circle cx="276" cy="12" r="118" fill="#d9efff" opacity=".58" />
      <circle cx="451" cy="122" r="105" fill="#93e0ec" opacity=".26" />
      <path d="M367 144c-26-26-70-33-105-24" fill="none" stroke="#45bfd2" strokeWidth="2" opacity=".35" />
      <path d="M112 87c0-28 37-41 56-13 18-28 56-15 56 13 0 30-56 70-56 70s-56-40-56-70Z"
        fill="#f2fbff" stroke="url(#heart-line)" strokeWidth="5" strokeLinejoin="round" />
      <path d="M126 99h25l9-21 13 42 11-22h25" fill="none" stroke="#168fe9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="242" y="88" className="welcome-art-script">Healthy Today…</text>
      <text x="242" y="116" className="welcome-art-script">Happier Tomorrow…</text>
      <g transform="translate(417 32)">
        <path d="M26 10h34v13H26z" fill="#d7ecf6" />
        <path d="M21 23h44l8 86a8 8 0 0 1-8 9H21a8 8 0 0 1-8-9l8-86Z"
          fill="url(#bottle-fill)" stroke="#b6dce9" strokeWidth="2" />
        <rect x="20" y="54" width="46" height="35" rx="4" fill="#b9eafa" opacity=".85" />
        <path d="M28 66h30M28 73h22" stroke="#64b7d5" strokeWidth="3" strokeLinecap="round" />
        <path d="M8 106c-14-6-15-23-4-31 16 6 18 20 4 31ZM82 105c16-7 18-23 5-32-16 7-18 20-5 32Z"
          fill="#64bb91" />
      </g>
      <g transform="translate(482 95) scale(.66)">
        <path d="M20 6h32v11H20z" fill="#d7ecf6" />
        <path d="M16 17h40l7 72a7 7 0 0 1-7 8H16a7 7 0 0 1-7-8l7-72Z"
          fill="url(#bottle-fill)" stroke="#b6dce9" strokeWidth="2" />
        <rect x="15" y="43" width="42" height="28" rx="4" fill="#ffd7b7" />
        <path d="M22 53h27M22 60h20" stroke="#df9c6e" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g transform="translate(390 143) rotate(-23)">
        <rect width="43" height="16" rx="8" fill="#f9fcff" stroke="#6fc8d7" strokeWidth="2" />
        <path d="M21 1v14" stroke="#6fc8d7" strokeWidth="2" />
        <path d="M1 8a7 7 0 0 1 7-7h13v14H8a7 7 0 0 1-7-7Z" fill="#69c9dc" />
      </g>
    </svg>
  );
}

function MedicineBottle({ name }) {
  return (
    <span className="stock-bottle" role="img" aria-label={`${name} medicine bottle`}>
      <svg viewBox="0 0 44 58" aria-hidden="true">
        <path d="M14 4h16v8H14z" fill="#d88a46" />
        <path d="M12 12h20l4 38a4 4 0 0 1-4 5H12a4 4 0 0 1-4-5l4-38Z" fill="#fff" stroke="#d8e2e8" strokeWidth="2" />
        <rect x="10" y="26" width="24" height="14" rx="2" fill="#f5d2ad" />
        <path d="M14 30h16M14 35h12" stroke="#bb8151" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function PatientDashboard() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [logs, setLogs] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/dashboard"),
      api.get("/medicines"),
      api.get("/schedules"),
      api.get("/medication-logs"),
      loadAccessiblePatients(user),
    ])
      .then(([dashboardResponse, medicineResponse, scheduleResponse, logResponse, patientOptions]) => {
        if (!active) return;
        setDashboard(dashboardResponse.data);
        setMedicines(medicineResponse.data);
        setSchedules(scheduleResponse.data);
        setLogs(logResponse.data);
        setPatients(patientOptions);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail || "Dashboard could not load.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const medicineById = useMemo(
    () => new Map(medicines.map((medicine) => [medicine.id, medicine])),
    [medicines],
  );
  const patientById = useMemo(
    () => new Map(patients.map((patient) => [patient.id, patient])),
    [patients],
  );
  const week = useMemo(() => weeklyAdherence(logs), [logs]);
  const firstName = user?.full_name?.trim().split(/\s+/)[0] || "there";
  const greeting = greetingForHour(new Date().getHours());
  const progress = dashboard?.adherence_percentage || 0;
  const circleLength = 2 * Math.PI * 43;
  const lowStock = (dashboard?.refill_predictions || [])
    .filter((prediction) => prediction.low_stock)
    .sort(
      (left, right) =>
        (left.estimated_days_remaining ?? Infinity) -
        (right.estimated_days_remaining ?? Infinity),
    )[0];
  const upcoming = (dashboard?.upcoming_reminders || [])
    .slice()
    .sort((left, right) => new Date(left.scheduled_for) - new Date(right.scheduled_for))
    .slice(0, 3);

  if (loading) {
    return <p className="loading-message dashboard-loading">Loading your dashboard…</p>;
  }
  if (error) return <p className="error-message">{error}</p>;
  if (!dashboard) return null;

  return (
    <section className="reference-dashboard">
      <div className="dashboard-welcome">
        <div className="dashboard-welcome-copy">
          <p className="welcome-overline">{user.role} dashboard</p>
          <h1>{greeting}, {firstName}!</h1>
          <p>Stay on track with your medication today.</p>
          <div className="welcome-date">
            <Icon name="calendar" size={18} />
            <span>{new Date().toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}</span>
          </div>
        </div>
        <div className="welcome-art-wrap"><WelcomeArtwork /></div>
      </div>

      <div className="dashboard-stat-grid">
        {metricCards.map(([label, key, icon, to, color]) => (
          <MetricCard
            key={key}
            label={label}
            value={dashboard[key]}
            icon={icon}
            to={to}
            color={color}
          />
        ))}
      </div>

      <div className="dashboard-feature-grid">
        <section className="dashboard-panel medication-progress-panel">
          <div className="reference-panel-heading">
            <span className="panel-title-icon progress-title-icon"><Icon name="chart" size={20} /></span>
            <h2>Medication Progress</h2>
          </div>
          <div className="medication-progress-content">
            <div
              className="reference-progress-ring"
              role="img"
              aria-label={`${progress}% adherence today`}
            >
              <svg viewBox="0 0 100 100">
                <circle className="reference-ring-track" cx="50" cy="50" r="43" />
                <circle
                  className="reference-ring-value"
                  cx="50"
                  cy="50"
                  r="43"
                  strokeDasharray={`${(progress / 100) * circleLength} ${circleLength}`}
                />
              </svg>
              <div className="reference-ring-copy">
                <strong>{progress}%</strong>
                <span>Adherence</span>
                <small>Today</small>
              </div>
            </div>
            <div className="progress-encouragement">
              <span className="trophy-icon"><Icon name="trophy" size={33} /></span>
              <div>
                <strong>
                  {dashboard.reminders_today === 0
                    ? "Ready for today?"
                    : progress >= 100
                      ? "Great Job!"
                      : progress >= 75
                        ? "Doing well!"
                        : "Keep going!"}
                </strong>
                <p>
                  {dashboard.reminders_today === 0
                    ? "Your medication plan will appear here."
                    : `${dashboard.taken_today} of ${dashboard.reminders_today} reminders taken today.`}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="dashboard-panel upcoming-panel">
          <div className="reference-panel-heading upcoming-panel-heading">
            <span className="panel-title-icon upcoming-title-icon"><Icon name="bell" size={19} /></span>
            <h2>Upcoming Reminders</h2>
            <Link to="/reminders" className="panel-view-link">
              View All <Icon name="arrowUpRight" size={16} />
            </Link>
          </div>
          {upcoming.length ? (
            <div className="upcoming-dose-list">
              {upcoming.map((reminder) => {
                const medicine = medicineById.get(reminder.medicine_id);
                const patient = patientById.get(reminder.patient_id);
                return (
                  <article className="upcoming-dose" key={reminder.id}>
                    <span className="upcoming-time">
                      <Icon name="sun" size={21} />
                      <time>
                        {new Date(reminder.snoozed_until || reminder.scheduled_for)
                          .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </time>
                    </span>
                    <span className="upcoming-dose-copy">
                      <strong>{medicine?.name || "Scheduled medicine"}</strong>
                      <span>
                        {medicine?.dosage || `${reminder.dose_quantity} dose`}
                        {user.role !== "patient" && patient?.full_name
                          ? ` · ${patient.full_name}`
                          : ""}
                        {" · "}{frequencyForMedicine(reminder.medicine_id, schedules)}
                      </span>
                    </span>
                    <span className={`upcoming-status upcoming-status-${reminder.status}`}>
                      {reminder.status === "snoozed" ? "Snoozed" : "Upcoming"}
                    </span>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="reference-empty">
              <Icon name="calendar" size={22} />
              <span>No upcoming reminders today</span>
            </div>
          )}
        </section>
      </div>

      <div className="dashboard-lower-grid">
        <section className="dashboard-panel weekly-panel">
          <div className="reference-panel-heading">
            <span className="panel-title-icon weekly-title-icon"><Icon name="chart" size={19} /></span>
            <h2>Weekly Adherence</h2>
            <Link to="/analytics/adherence" className="panel-view-link" aria-label="View adherence analytics">
              <Icon name="arrowUpRight" size={16} />
            </Link>
          </div>
          <div className="weekly-chart">
            <div className="weekly-y-axis" aria-hidden="true">
              <span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span>
            </div>
            <div className="weekly-plot">
              <div className="weekly-grid-lines" aria-hidden="true">
                <span /><span /><span /><span /><span />
              </div>
              {week.map((day) => (
                <div className="weekly-day" key={day.key}>
                  <strong>{day.adherence === null ? "—" : `${day.adherence}%`}</strong>
                  <div
                    className="weekly-bar-track"
                    title={`${day.label}: ${day.recorded ? `${day.adherence}% from ${day.recorded} recorded doses` : "No recorded doses"}`}
                    aria-label={`${day.label}: ${day.adherence === null ? "no recorded doses" : `${day.adherence}% adherence`}`}
                  >
                    {day.adherence !== null && (
                      <span style={{ height: `${day.adherence}%` }} />
                    )}
                  </div>
                  <span>{day.label}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="weekly-chart-note">Calculated from recorded taken and missed doses.</p>
        </section>

        <section className="dashboard-panel low-stock-panel">
          <div className="reference-panel-heading">
            <span className="panel-title-icon low-stock-title-icon"><Icon name="activity" size={19} /></span>
            <h2>Low Stock Alert</h2>
            <Link to="/refills" className="panel-view-link">View All <Icon name="arrowUpRight" size={15} /></Link>
          </div>
          {lowStock ? (
            <>
              <div className="low-stock-alert">
                <MedicineBottle name={lowStock.medicine_name} />
                <div>
                  <strong>{lowStock.medicine_name}</strong>
                  <span>
                    {lowStock.quantity_remaining} {lowStock.stock_unit} left
                  </span>
                </div>
              </div>
              <Link className="plan-refill-button" to="/refills">
                <Icon name="calendar" size={16} />
                View refill estimate
              </Link>
              <p className="stock-estimate-note">Estimate only—not a prescription.</p>
            </>
          ) : (
            <div className="reference-empty low-stock-empty">
              <Icon name="check" size={22} />
              <span>No low-stock medicines</span>
              <small>Stock alerts appear when an estimate is low.</small>
            </div>
          )}
        </section>

        <section className="dashboard-panel quick-actions-panel reference-quick-actions">
          <div className="reference-panel-heading">
            <span className="panel-title-icon quick-title-icon"><Icon name="plus" size={19} /></span>
            <h2>Quick Actions</h2>
          </div>
          <div className="reference-quick-grid">
            <Link to="/medicines" className="reference-quick-action quick-blue">
              <Icon name="plus" size={21} /><span>Add Medicine</span>
            </Link>
            <Link to="/medicines/recognize" className="reference-quick-action quick-mint">
              <Icon name="camera" size={21} /><span>Upload &amp; Scan</span>
            </Link>
            <Link to="/history" className="reference-quick-action quick-lavender">
              <Icon name="clock" size={21} /><span>View History</span>
            </Link>
            <Link to="/refills" className="reference-quick-action quick-aqua">
              <Icon name="refresh" size={21} /><span>Check Refills</span>
            </Link>
          </div>
        </section>
      </div>
    </section>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const location = useLocation();

  return (
    <>
      {location.state?.accessDenied && (
        <p className="error-message" role="alert">
          You do not have permission to view {location.state.attemptedPath}. You were returned to your dashboard.
        </p>
      )}
      {user?.role === "caregiver"
        ? <CaregiverDashboard />
        : user?.role === "admin"
          ? <AdminDashboard />
          : <PatientDashboard />}
    </>
  );
}
