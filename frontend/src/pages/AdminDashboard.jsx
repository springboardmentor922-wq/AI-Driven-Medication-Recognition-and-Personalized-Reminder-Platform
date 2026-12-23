import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import Icon from "../components/Icon";

export default function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [userCounts, setUserCounts] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/admin/users"),
      api.get("/admin/summary"),
      api.get("/admin/assignments"),
      api.get("/dashboard"),
    ])
      .then(([userResponse, summaryResponse, assignmentResponse, dashboardResponse]) => {
        if (!active) return;
        setUsers(userResponse.data);
        setUserCounts(summaryResponse.data);
        setAssignments(assignmentResponse.data);
        setOverview(dashboardResponse.data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.detail || "Administration overview could not load.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const pendingAssignments = assignments.filter((item) => item.status === "pending");
  const adherence = overview?.taken_today + overview?.missed_today
    ? Math.round((overview.taken_today / (overview.taken_today + overview.missed_today)) * 100)
    : 0;

  return (
    <section className="admin-dashboard-page">
      <div className="page-heading">
        <div><p className="eyebrow">SYSTEM OVERVIEW</p><h1>Admin dashboard</h1><p className="intro">Account totals and medication metrics from the current PillSync API.</p></div>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {loading ? <p className="loading-message">Loading administration data…</p> : overview && (
        <>
          <div className="dashboard-stat-grid admin-stat-grid">
            <Link to="/admin/users" className="dashboard-stat-card metric-blue">
              <span className="dashboard-stat-icon"><Icon name="people" size={24} /></span>
              <span className="dashboard-stat-copy"><span>Total accounts</span><strong>{userCounts.total_users}</strong></span>
            </Link>
            <Link to="/admin/users" className="dashboard-stat-card metric-mint">
              <span className="dashboard-stat-icon"><Icon name="user" size={24} /></span>
              <span className="dashboard-stat-copy"><span>Patients</span><strong>{userCounts.patients}</strong></span>
            </Link>
            <Link to="/admin/users" className="dashboard-stat-card metric-green">
              <span className="dashboard-stat-icon"><Icon name="people" size={24} /></span>
              <span className="dashboard-stat-copy"><span>Caregivers</span><strong>{userCounts.caregivers}</strong></span>
            </Link>
            <Link to="/admin/assignments" className="dashboard-stat-card metric-coral">
              <span className="dashboard-stat-icon"><Icon name="activity" size={24} /></span>
              <span className="dashboard-stat-copy"><span>Pending assignments</span><strong>{pendingAssignments.length}</strong></span>
            </Link>
          </div>

          <div className="dashboard-feature-grid">
            <section className="dashboard-panel">
              <div className="reference-panel-heading">
                <span className="panel-title-icon progress-title-icon"><Icon name="chart" size={19} /></span>
                <h2>System medication metrics</h2>
                <Link to="/analytics/adherence" className="panel-view-link">Analytics <Icon name="arrowUpRight" size={15} /></Link>
              </div>
              <div className="admin-metric-list">
                <div><span>Medicines on file</span><strong>{overview.total_medicines}</strong></div>
                <div><span>Today's reminders</span><strong>{overview.reminders_today}</strong></div>
                <div><span>Doses recorded taken today</span><strong>{overview.taken_today}</strong></div>
                <div><span>Doses recorded missed today</span><strong>{overview.missed_today}</strong></div>
                <div><span>Today's recorded-dose adherence</span><strong>{adherence}%</strong></div>
                <div><span>Low-stock estimates</span><strong>{overview.low_stock_count}</strong></div>
              </div>
              <p className="medical-disclaimer">Metrics summarize recorded medication data and are not clinical assessments.</p>
            </section>

            <section className="dashboard-panel">
              <div className="reference-panel-heading">
                <span className="panel-title-icon upcoming-title-icon"><Icon name="people" size={19} /></span>
                <h2>Assignment requests</h2>
                <Link to="/admin/assignments" className="panel-view-link">Manage <Icon name="arrowUpRight" size={15} /></Link>
              </div>
              {pendingAssignments.length ? pendingAssignments.slice(0, 5).map((assignment) => {
                const caregiver = users.find((item) => item.id === assignment.caregiver_id);
                const patient = users.find((item) => item.id === assignment.patient_id);
                return (
                  <article className="admin-assignment-row" key={assignment.id}>
                    <span><strong>{caregiver?.full_name || "Caregiver"}</strong><small>requests access to {patient?.full_name || "a patient"}</small></span>
                    <span className="status-pill status-pending">Pending patient consent</span>
                  </article>
                );
              }) : <div className="reference-empty"><Icon name="check" size={22} /><span>No pending access requests</span></div>}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
