import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import { loadAccessiblePatients } from "../api/patients";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";

function dashboardQuery(patientId) {
  return { params: { patient_id: Number(patientId) } };
}

export default function CaregiverDashboard() {
  const { user } = useAuth();
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [overview, setOverview] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [adherence, setAdherence] = useState(null);
  const [refills, setRefills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    loadAccessiblePatients(user)
      .then((options) => {
        if (!active) return;
        setPatients(options);
        setPatientId(options.length ? String(options[0].id) : "");
        setLoading(false);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.response?.data?.detail || "Assigned patients could not load.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!patientId) return undefined;
    let active = true;
    const query = dashboardQuery(patientId);
    setLoading(true);
    setError("");
    Promise.all([
      api.get("/dashboard", query),
      api.get("/medicines", query),
      api.get("/reminders", query),
      api.get("/analytics/adherence", { params: { ...query.params, period: "week" } }),
      api.get("/refills", query),
    ])
      .then(([dashboardResponse, medicineResponse, reminderResponse, adherenceResponse, refillResponse]) => {
        if (!active) return;
        setOverview(dashboardResponse.data);
        setMedicines(medicineResponse.data);
        setReminders(reminderResponse.data);
        setAdherence(adherenceResponse.data);
        setRefills(refillResponse.data);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.response?.data?.detail || "Patient overview could not load.");
        setOverview(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [patientId]);

  const selectedPatient = useMemo(
    () => patients.find((patient) => String(patient.id) === patientId),
    [patients, patientId],
  );
  const lowStock = refills.filter((prediction) => prediction.low_stock);
  const recentMissed = reminders
    .filter((reminder) => reminder.status === "missed")
    .slice(0, 4);

  return (
    <section className="caregiver-dashboard-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">CAREGIVER OVERVIEW</p>
          <h1>Care dashboard</h1>
          <p className="intro">Monitor medication care only for patients who have approved your access.</p>
        </div>
        <label className="filter-label">
          Patient
          <select
            aria-label="Select assigned patient"
            value={patientId}
            disabled={!patients.length}
            onChange={(event) => setPatientId(event.target.value)}
          >
            {patients.map((patient) => (
              <option key={patient.id} value={patient.id}>{patient.full_name}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}
      {loading ? (
        <p className="loading-message">Loading approved patient information…</p>
      ) : !patients.length ? (
        <div className="panel empty-state">
          <strong>No approved patients yet</strong>
          <span>Patient information appears here after a patient approves your access request.</span>
          <Link className="button-primary button-link" to="/care-team">View patient access</Link>
        </div>
      ) : overview && (
        <>
          <div className="dashboard-welcome caregiver-welcome">
            <div className="dashboard-welcome-copy">
              <p className="welcome-overline">APPROVED PATIENT</p>
              <h1>{selectedPatient?.full_name || "Patient overview"}</h1>
              <p>Medication schedules, adherence and stock at a glance.</p>
              <div className="welcome-date">
                <Icon name="people" size={18} />
                <span>{patients.length} approved {patients.length === 1 ? "patient" : "patients"}</span>
              </div>
            </div>
          </div>

          <div className="dashboard-stat-grid">
            <article className="dashboard-stat-card metric-blue">
              <span className="dashboard-stat-icon"><Icon name="capsule" size={24} /></span>
              <span className="dashboard-stat-copy"><span>Medicines</span><strong>{overview.total_medicines}</strong></span>
            </article>
            <article className="dashboard-stat-card metric-mint">
              <span className="dashboard-stat-icon"><Icon name="calendar" size={24} /></span>
              <span className="dashboard-stat-copy"><span>Today's reminders</span><strong>{overview.reminders_today}</strong></span>
            </article>
            <article className="dashboard-stat-card metric-coral">
              <span className="dashboard-stat-icon"><Icon name="bell" size={24} /></span>
              <span className="dashboard-stat-copy"><span>Missed doses</span><strong>{overview.missed_today}</strong></span>
            </article>
            <article className="dashboard-stat-card metric-green">
              <span className="dashboard-stat-icon"><Icon name="chart" size={24} /></span>
              <span className="dashboard-stat-copy"><span>Weekly adherence</span><strong>{adherence?.adherence_percentage ?? 0}%</strong></span>
            </article>
          </div>

          <div className="dashboard-feature-grid">
            <section className="dashboard-panel">
              <div className="reference-panel-heading">
                <span className="panel-title-icon upcoming-title-icon"><Icon name="clock" size={19} /></span>
                <h2>Recent missed doses</h2>
                <Link to="/reminders" className="panel-view-link">Reminders <Icon name="arrowUpRight" size={15} /></Link>
              </div>
              {recentMissed.length ? (
                <div className="upcoming-dose-list">
                  {recentMissed.map((reminder) => (
                    <article className="upcoming-dose" key={reminder.id}>
                      <span className="upcoming-time">
                        <Icon name="clock" size={18} />
                        <time>{new Date(reminder.scheduled_for).toLocaleDateString()}</time>
                      </span>
                      <span className="upcoming-dose-copy">
                        <strong>{medicines.find((medicine) => medicine.id === reminder.medicine_id)?.name || "Medication dose"}</strong>
                        <span>{reminder.dose_quantity} dose · {new Date(reminder.scheduled_for).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </span>
                      <span className="upcoming-status upcoming-status-missed">Missed</span>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="reference-empty"><Icon name="check" size={22} /><span>No missed doses recorded</span></div>
              )}
            </section>

            <section className="dashboard-panel">
              <div className="reference-panel-heading">
                <span className="panel-title-icon low-stock-title-icon"><Icon name="activity" size={19} /></span>
                <h2>Refill alerts</h2>
                <Link to="/refills" className="panel-view-link">View All <Icon name="arrowUpRight" size={15} /></Link>
              </div>
              {lowStock.length ? lowStock.slice(0, 4).map((item) => (
                <div className="low-stock-alert" key={item.medicine_id}>
                  <Icon name="capsule" size={21} />
                  <div><strong>{item.medicine_name}</strong><span>{item.quantity_remaining} {item.stock_unit} remaining · estimate only</span></div>
                </div>
              )) : (
                <div className="reference-empty"><Icon name="check" size={22} /><span>No low-stock alerts</span></div>
              )}
            </section>
          </div>

          <section className="panel caregiver-quick-links">
            <div className="panel-heading"><div><p className="eyebrow">PATIENT CARE</p><h2>Review care details</h2></div></div>
            <div className="reference-quick-grid">
              <Link to="/medicines" className="reference-quick-action quick-blue"><Icon name="medicine" size={20} /><span>Medicines</span></Link>
              <Link to="/schedules" className="reference-quick-action quick-mint"><Icon name="calendar" size={20} /><span>Schedule</span></Link>
              <Link to="/history" className="reference-quick-action quick-lavender"><Icon name="clock" size={20} /><span>Medication history</span></Link>
              <Link to="/analytics/adherence" className="reference-quick-action quick-aqua"><Icon name="chart" size={20} /><span>Adherence report</span></Link>
            </div>
          </section>
        </>
      )}
    </section>
  );
}
