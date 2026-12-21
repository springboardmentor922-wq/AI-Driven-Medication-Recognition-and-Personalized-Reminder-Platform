import { useEffect, useState } from "react";
import api from "../api";
import { loadAccessiblePatients } from "../api/patients";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";

const periods = {
  day: "Today",
  week: "This week",
  month: "This month",
};

export default function AdherencePage() {
  const { user } = useAuth();
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [period, setPeriod] = useState("week");
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadAccessiblePatients(user)
      .then((patientsForView) => {
        if (active) {
          setPatients(patientsForView);
          if (patientsForView.length) {
            setPatientId(String(patientsForView[0].id));
          } else if (user.role !== "patient") {
            setLoading(false);
          }
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail || "Patient list could not load.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (user.role !== "patient" && !patientId) return undefined;
    let active = true;
    setLoading(true);
    setError("");
    api
      .get("/analytics/adherence", {
        params: {
          period,
          ...(user.role === "patient" ? {} : { patient_id: patientId }),
        },
      })
      .then(({ data }) => {
        if (active) setSummary(data);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail ||
              "Adherence data could not load.",
          );
          setSummary(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [patientId, period, user.role]);

  const takenPercent = summary?.scheduled_doses
    ? Math.round((summary.taken_doses / summary.scheduled_doses) * 100)
    : 0;
  const missedPercent = summary?.scheduled_doses
    ? 100 - takenPercent
    : 0;
  const circumference = 2 * Math.PI * 43;

  return (
    <section>
      <div className="page-heading adherence-heading">
        <div>
          <p className="eyebrow">YOUR PROGRESS</p>
          <h1>Adherence analytics</h1>
          <p className="intro">
            A clear picture of doses recorded as taken or missed.
          </p>
        </div>
        <div className="analytics-toolbar analytics-toolbar-compact">
          {user.role !== "patient" && (
            <label>
              Patient
              <select
                value={patientId}
                onChange={(event) => setPatientId(event.target.value)}
                disabled={!patients.length}
              >
                {patients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.full_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Reporting period
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              <option value="day">Today</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
            </select>
          </label>
        </div>
      </div>
      {error && <p className="error-message">{error}</p>}
      {loading ? (
        <p className="loading-message">Loading your adherence summary…</p>
      ) : summary ? (
        <>
          <div className="analytics-overview">
            <section className="panel analytics-score-panel">
              <div>
                <p className="eyebrow">{periods[period]} SUMMARY</p>
                <h2>Consistency, at a glance</h2>
                <p className="analytics-range">
                  {summary.start_date} <span>—</span> {summary.end_date}
                </p>
              </div>
              <div
                className="analytics-ring"
                role="img"
                aria-label={`${summary.adherence_percentage}% adherence`}
              >
                <svg viewBox="0 0 100 100">
                  <circle className="ring-track" cx="50" cy="50" r="43" />
                  <circle
                    className="ring-progress"
                    cx="50"
                    cy="50"
                    r="43"
                    strokeDasharray={`${(summary.adherence_percentage / 100) * circumference} ${circumference}`}
                  />
                </svg>
                <div className="ring-copy">
                  <strong>{summary.adherence_percentage}%</strong>
                  <span>adherence</span>
                </div>
              </div>
            </section>
            <div className="analytics-stat-grid">
              <article className="metric-card">
                <span className="metric-icon"><Icon name="activity" size={18} /></span>
                <span className="metric-label">Recorded doses</span>
                <strong>{summary.scheduled_doses}</strong>
              </article>
              <article className="metric-card metric-taken">
                <span className="metric-icon"><Icon name="check" size={18} /></span>
                <span className="metric-label">Taken</span>
                <strong>{summary.taken_doses}</strong>
              </article>
              <article className="metric-card metric-missed">
                <span className="metric-icon"><Icon name="clock" size={18} /></span>
                <span className="metric-label">Missed</span>
                <strong>{summary.missed_doses}</strong>
              </article>
            </div>
          </div>
          <section className="panel adherence-chart-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">DOSE BREAKDOWN</p>
                <h2>Taken vs. missed</h2>
              </div>
              <span className="analytics-badge">{periods[period]}</span>
            </div>
            {summary.scheduled_doses ? (
              <>
                <div
                  className="adherence-stacked-bar"
                  role="img"
                  aria-label={`${summary.taken_doses} taken, ${summary.missed_doses} missed`}
                >
                  <span
                    className="stacked-taken"
                    style={{ width: `${takenPercent}%` }}
                  />
                  <span
                    className="stacked-missed"
                    style={{ width: `${missedPercent}%` }}
                  />
                </div>
                <div className="adherence-legend">
                  <span><i className="legend-dot legend-taken" />Taken <strong>{summary.taken_doses}</strong></span>
                  <span><i className="legend-dot legend-missed" />Missed <strong>{summary.missed_doses}</strong></span>
                  <span>{summary.scheduled_doses} total records</span>
                </div>
              </>
            ) : (
              <div className="empty-state analytics-empty">
                <span className="empty-icon"><Icon name="chart" size={22} /></span>
                <strong>No dose records for {periods[period].toLowerCase()}</strong>
                <span>Mark a reminder Taken or Missed to start your summary.</span>
              </div>
            )}
          </section>
          <p className="medical-disclaimer">
            This summary reflects recorded doses and is not a clinical assessment.
          </p>
        </>
      ) : (
        <div className="panel empty-state analytics-empty">
          <span className="empty-icon"><Icon name="chart" size={22} /></span>
          <strong>No patient data available</strong>
          <span>Select or connect a patient to view adherence.</span>
        </div>
      )}
    </section>
  );
}
