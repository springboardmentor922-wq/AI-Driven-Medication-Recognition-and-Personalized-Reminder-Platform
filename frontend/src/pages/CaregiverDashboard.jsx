
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  UserRound,
  Users,
  UserRoundCheck,
  Mail,
  Phone,
  MapPin,
  ArrowRight,
  HeartPulse,
  RefreshCw,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import DashboardLayout from "../components/DashboardLayout";
import { getAssignedPatients } from "../services/profileService";

function CaregiverDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchPatients = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getAssignedPatients();
      setPatients(data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Failed to load assigned patients."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  return (
    <DashboardLayout
      title="Caregiver Dashboard"
      subtitle="Monitor and manage your assigned patients"
    >
      {/* Welcome Section */}
      <section className="caregiver-welcome-banner">
        <div>
          <span className="caregiver-welcome-label">
            CAREGIVER PORTAL
          </span>

          <h2>
            Welcome, {user?.full_name || "Caregiver"}!
          </h2>

          <p>
            Stay connected with your assigned patients and
            access their healthcare information.
          </p>
        </div>

        <div className="caregiver-welcome-icon">
          <HeartPulse size={52} />
        </div>
      </section>

      {/* Statistics */}
      <section className="caregiver-stats-grid">
        <div className="caregiver-stat-card">
          <div className="caregiver-stat-icon teal">
            <Users size={23} />
          </div>

          <div>
            <span>Total Assigned Patients</span>
            <h3>
              {loading ? "..." : patients.length}
            </h3>
          </div>
        </div>

        <div className="caregiver-stat-card">
          <div className="caregiver-stat-icon blue">
            <UserRoundCheck size={23} />
          </div>

          <div>
            <span>Account Role</span>
            <h3 className="caregiver-stat-text">Caregiver</h3>
          </div>
        </div>

        <div className="caregiver-stat-card">
          <div className="caregiver-stat-icon purple">
            <UserRound size={23} />
          </div>

          <div>
            <span>Profile</span>
            <h3 className="caregiver-stat-text">Personal</h3>
          </div>

          <button
            className="caregiver-stat-link"
            onClick={() => navigate("/caregiver/profile")}
          >
            View <ArrowRight size={15} />
          </button>
        </div>
      </section>

      {/* Assigned Patients */}
      <section className="caregiver-patients-section">
        <div className="caregiver-section-heading">
          <div>
            <h3>My Assigned Patients</h3>
            <p>
              View patient information and access their health records.
            </p>
          </div>

          <button
            className="btn-secondary caregiver-refresh-button"
            onClick={fetchPatients}
            disabled={loading}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {loading && (
          <div className="caregiver-empty-state">
            <p>Loading assigned patients...</p>
          </div>
        )}

        {!loading && error && (
          <div className="caregiver-error-state">
            <p>{error}</p>
            <button
              className="btn-primary"
              onClick={fetchPatients}
            >
              Try Again
            </button>
          </div>
        )}

        {!loading && !error && patients.length === 0 && (
          <div className="caregiver-empty-state">
            <div className="caregiver-empty-icon">
              <Users size={32} />
            </div>

            <h4>No Patients Assigned</h4>
            <p>
              You don't have any patients assigned to your account yet.
              Please check again later.
            </p>
          </div>
        )}

        {!loading && !error && patients.length > 0 && (
          <div className="caregiver-patient-grid">
            {patients.map((patient) => (
              <article
                className="caregiver-patient-card"
                key={patient.id}
              >
                <div className="caregiver-patient-card-header">
                  <div className="caregiver-patient-avatar">
                    <UserRound size={25} />
                  </div>

                  <span className="caregiver-patient-status">
                    <span></span>
                    Active Patient
                  </span>
                </div>

                <h4>{patient.full_name}</h4>

                <div className="caregiver-patient-info">
                  <div>
                    <Mail size={16} />
                    <span>{patient.email}</span>
                  </div>

                  <div>
                    <Phone size={16} />
                    <span>{patient.phone || "Not provided"}</span>
                  </div>

                  <div>
                    <MapPin size={16} />
                    <span>{patient.address || "Not provided"}</span>
                  </div>
                </div>

                <button
                  className="btn-primary caregiver-view-button"
                  onClick={() =>
                    navigate(`/caregiver/patient/${patient.id}`)
                  }
                >
                  View Patient Details
                  <ArrowRight size={17} />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Future Features */}
      <section className="caregiver-upcoming-section">
        <div className="caregiver-section-heading">
          <div>
            <h3>Upcoming Features</h3>
            <p>More healthcare management capabilities planned for PillSync.</p>
          </div>
        </div>

        <div className="caregiver-upcoming-grid">
          <div className="caregiver-upcoming-card">
            <HeartPulse size={21} />
            <div>
              <strong>Medication Reminders</strong>
              <span>Coming Soon</span>
            </div>
          </div>

          <div className="caregiver-upcoming-card">
            <RefreshCw size={21} />
            <div>
              <strong>Adherence Tracking</strong>
              <span>Coming Soon</span>
            </div>
          </div>
        </div>
      </section>
    </DashboardLayout>
  );
}

export default CaregiverDashboard;
