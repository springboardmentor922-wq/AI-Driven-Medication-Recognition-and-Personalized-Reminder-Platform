
import { useEffect, useMemo, useState } from "react";
import {
  Users,
  Pill,
  CalendarDays,
  ClipboardCheck,
  Activity,
  Clock,
  AlertCircle,
  CheckCircle2,
  HeartPulse,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  UserRound,
} from "lucide-react";

import api from "../services/api";
import "./CaregiverDashboard.css";

function CaregiverDashboard() {
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [doses, setDoses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [patientLoading, setPatientLoading] = useState(false);
  const [error, setError] = useState("");

  const loadPatients = async () => {
    try {
      setError("");
      const response = await api.get("/caregivers/patients");
      const data = Array.isArray(response.data) ? response.data : [];

      setPatients(data);

      setSelectedPatient((previous) => {
        if (!previous) return data[0] || null;

        return (
          data.find(
            (patient) => patient.patient_id === previous.patient_id
          ) || data[0] || null
        );
      });
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to load connected patients."
      );
    } finally {
      setLoading(false);
    }
  };

  const loadPatientData = async (patientId) => {
    setPatientLoading(true);
    setError("");

    try {
      const results = await Promise.allSettled([
        api.get(`/caregivers/patients/${patientId}/medicines`),
        api.get(`/caregivers/patients/${patientId}/schedules`),
        api.get(`/caregivers/patients/${patientId}/doses`),
      ]);

      setMedicines(
        results[0].status === "fulfilled" &&
        Array.isArray(results[0].value.data)
          ? results[0].value.data
          : []
      );

      setSchedules(
        results[1].status === "fulfilled" &&
        Array.isArray(results[1].value.data)
          ? results[1].value.data
          : []
      );

      setDoses(
        results[2].status === "fulfilled" &&
        Array.isArray(results[2].value.data)
          ? results[2].value.data
          : []
      );

      if (results.every((result) => result.status === "rejected")) {
        setError("Unable to load this patient's information.");
      }
    } finally {
      setPatientLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
  }, []);

  useEffect(() => {
    if (!selectedPatient) {
      setMedicines([]);
      setSchedules([]);
      setDoses([]);
      return;
    }

    loadPatientData(selectedPatient.patient_id);
  }, [selectedPatient?.patient_id]);

  const taken = useMemo(
    () =>
      doses.filter(
        (dose) => dose.status?.toLowerCase() === "taken"
      ).length,
    [doses]
  );

  const missed = useMemo(
    () =>
      doses.filter(
        (dose) => dose.status?.toLowerCase() === "missed"
      ).length,
    [doses]
  );

  const pending = useMemo(
    () =>
      doses.filter(
        (dose) =>
          ["pending", "snoozed"].includes(dose.status?.toLowerCase())
      ).length,
    [doses]
  );

  const adherence = useMemo(() => {
    const completed = taken + missed;
    return completed > 0 ? Math.round((taken / completed) * 100) : 0;
  }, [taken, missed]);

  const stats = [
    {
      title: "Connected Patients",
      value: patients.length,
      subtitle: "Patients under your care",
      icon: Users,
      color: "teal",
    },
    {
      title: "Total Medicines",
      value: medicines.length,
      subtitle: "For selected patient",
      icon: Pill,
      color: "blue",
    },
    {
      title: "Active Schedules",
      value: schedules.length,
      subtitle: "Medication schedules",
      icon: CalendarDays,
      color: "purple",
    },
    {
      title: "Medication Adherence",
      value: `${adherence}%`,
      subtitle: "Based on recorded doses",
      icon: TrendingUp,
      color: "green",
    },
  ];

  const recentDoses = useMemo(() => {
    return [...doses].sort((a, b) => {
      const dateA = new Date(
        a.scheduled_at || a.scheduled_time || 0
      ).getTime();

      const dateB = new Date(
        b.scheduled_at || b.scheduled_time || 0
      ).getTime();

      return dateB - dateA;
    });
  }, [doses]);

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString([], {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  if (loading) {
    return (
      <div className="caregiver-page">
        <div className="caregiver-loading">
          <RefreshCw className="caregiver-spin" size={25} />
          <p>Preparing your caregiver dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="caregiver-page">
      {/* Welcome Banner */}
      <section className="caregiver-hero">
        <div className="caregiver-hero-content">
          <span className="caregiver-eyebrow">
            <HeartPulse size={15} />
            PILLSYNC CARE CENTER
          </span>

          <h1>Care that makes a difference.</h1>

          <p>
            Monitor your connected patients, follow their medication
            activities and stay informed about their progress.
          </p>

          <div className="caregiver-hero-meta">
            <span>
              <ShieldCheck size={16} />
              Caregiver workspace
            </span>
            <span>
              <Users size={16} />
              {patients.length} connected{" "}
              {patients.length === 1 ? "patient" : "patients"}
            </span>
          </div>
        </div>

        <div className="caregiver-hero-art">
          <div className="caregiver-hero-circle caregiver-circle-one" />
          <div className="caregiver-hero-circle caregiver-circle-two" />
          <div className="caregiver-hero-icon">
            <HeartPulse size={65} strokeWidth={1.5} />
          </div>
        </div>
      </section>

      {error && (
        <div className="caregiver-error">
          <AlertCircle size={19} />
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <section className="caregiver-section">
        <div className="caregiver-section-heading">
          <div>
            <span className="caregiver-section-label">OVERVIEW</span>
            <h2>Your care summary</h2>
            <p>A quick overview of your connected patient's information.</p>
          </div>

          <button
            className="caregiver-refresh-btn"
            onClick={() => {
              if (selectedPatient) {
                loadPatientData(selectedPatient.patient_id);
              }
              loadPatients();
            }}
            disabled={patientLoading}
          >
            <RefreshCw
              size={16}
              className={patientLoading ? "caregiver-spin" : ""}
            />
            Refresh
          </button>
        </div>

        <div className="caregiver-stats">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <article
                className={`caregiver-stat-card ${stat.color}`}
                key={stat.title}
              >
                <div className="caregiver-stat-top">
                  <div className="caregiver-stat-icon">
                    <Icon size={22} />
                  </div>
                  <span className="caregiver-stat-indicator">
                    <span />
                    Overview
                  </span>
                </div>

                <h3>{patientLoading ? "..." : stat.value}</h3>
                <p className="caregiver-stat-title">{stat.title}</p>
                <span className="caregiver-stat-subtitle">
                  {stat.subtitle}
                </span>
              </article>
            );
          })}
        </div>
      </section>

      {/* Connected Patients */}
      <section className="caregiver-section caregiver-panel">
        <div className="caregiver-section-heading">
          <div>
            <span className="caregiver-section-label">PATIENTS</span>
            <h2>My connected patients</h2>
            <p>Select a patient to view their medication information.</p>
          </div>

          <div className="caregiver-patient-count">
            <Users size={17} />
            {patients.length} connected
          </div>
        </div>

        {patients.length === 0 ? (
          <div className="caregiver-empty">
            <div className="caregiver-empty-icon">
              <Users size={28} />
            </div>
            <h3>No connected patients yet</h3>
            <p>
              Patients must accept your connection request before they
              appear here.
            </p>
          </div>
        ) : (
          <div className="caregiver-patient-list">
            {patients.map((patient) => {
              const active =
                selectedPatient?.patient_id === patient.patient_id;

              return (
                <button
                  key={patient.patient_id}
                  className={`caregiver-patient ${
                    active ? "active" : ""
                  }`}
                  onClick={() => setSelectedPatient(patient)}
                >
                  <div className="caregiver-patient-avatar">
                    <UserRound size={23} />
                  </div>

                  <span className="caregiver-patient-info">
                    <strong>{patient.name || "Patient"}</strong>
                    <small>{patient.email}</small>
                  </span>

                  {active && (
                    <span className="caregiver-selected-check">
                      <CheckCircle2 size={19} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Selected Patient Details */}
      {selectedPatient && (
        <>
          <section className="caregiver-selected-patient">
            <div className="caregiver-selected-avatar">
              <UserRound size={28} />
            </div>

            <div className="caregiver-selected-info">
              <span>SELECTED PATIENT</span>
              <h2>{selectedPatient.name || "Patient"}</h2>
              <p>{selectedPatient.email}</p>
            </div>

            <div className="caregiver-connected-badge">
              <CheckCircle2 size={15} />
              Connected
            </div>
          </section>

          {patientLoading ? (
            <div className="caregiver-loading caregiver-inline-loading">
              <RefreshCw className="caregiver-spin" size={22} />
              <p>Loading patient information...</p>
            </div>
          ) : (
            <>
              {/* Dose Overview */}
              <section className="caregiver-dose-overview">
                <article className="caregiver-dose-card taken">
                  <div className="caregiver-dose-icon">
                    <CheckCircle2 size={21} />
                  </div>
                  <div>
                    <span>Doses taken</span>
                    <h3>{taken}</h3>
                  </div>
                </article>

                <article className="caregiver-dose-card missed">
                  <div className="caregiver-dose-icon">
                    <AlertCircle size={21} />
                  </div>
                  <div>
                    <span>Doses missed</span>
                    <h3>{missed}</h3>
                  </div>
                </article>

                <article className="caregiver-dose-card pending">
                  <div className="caregiver-dose-icon">
                    <Clock size={21} />
                  </div>
                  <div>
                    <span>Pending doses</span>
                    <h3>{pending}</h3>
                  </div>
                </article>
              </section>

              {/* Adherence Progress */}
              <section className="caregiver-panel caregiver-adherence-panel">
                <div className="caregiver-adherence-heading">
                  <div className="caregiver-panel-icon">
                    <Activity size={21} />
                  </div>
                  <div>
                    <h2>Medication adherence</h2>
                    <p>
                      Based on doses marked as taken or missed.
                    </p>
                  </div>
                </div>

                <div className="caregiver-adherence-content">
                  <div className="caregiver-progress-track">
                    <div
                      className="caregiver-progress-fill"
                      style={{ width: `${adherence}%` }}
                    />
                  </div>

                  <strong>{adherence}%</strong>
                </div>
              </section>

              {/* Medicines and Schedules */}
              <section className="caregiver-data-grid">
                <div className="caregiver-panel">
                  <div className="caregiver-panel-heading">
                    <div className="caregiver-panel-icon">
                      <Pill size={21} />
                    </div>
                    <div>
                      <h2>Patient medicines</h2>
                      <p>{medicines.length} medicines listed</p>
                    </div>
                  </div>

                  {medicines.length === 0 ? (
                    <div className="caregiver-empty compact">
                      <Pill size={25} />
                      <p>No medicines available.</p>
                    </div>
                  ) : (
                    <div className="caregiver-list">
                      {medicines.map((medicine) => (
                        <div
                          className="caregiver-list-item"
                          key={medicine.id}
                        >
                          <div className="caregiver-list-icon medicine">
                            <Pill size={19} />
                          </div>

                          <div className="caregiver-list-details">
                            <strong>{medicine.name}</strong>
                            <p>
                              {medicine.dosage ||
                                "Dosage not specified"}
                            </p>
                          </div>

                          <span className="caregiver-item-arrow">›</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="caregiver-panel">
                  <div className="caregiver-panel-heading">
                    <div className="caregiver-panel-icon">
                      <CalendarDays size={21} />
                    </div>
                    <div>
                      <h2>Patient schedules</h2>
                      <p>{schedules.length} schedules listed</p>
                    </div>
                  </div>

                  {schedules.length === 0 ? (
                    <div className="caregiver-empty compact">
                      <CalendarDays size={25} />
                      <p>No schedules available.</p>
                    </div>
                  ) : (
                    <div className="caregiver-list">
                      {schedules.map((schedule) => (
                        <div
                          className="caregiver-list-item"
                          key={schedule.id}
                        >
                          <div className="caregiver-list-icon schedule">
                            <Clock size={19} />
                          </div>

                          <div className="caregiver-list-details">
                            <strong>
                              {schedule.medicine_name || "Medication"}
                            </strong>
                            <p>
                              {schedule.time ||
                                (Array.isArray(schedule.times)
                                  ? schedule.times.join(", ")
                                  : "Time not specified")}
                            </p>
                          </div>

                          <span className="caregiver-item-arrow">›</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Recent Dose History */}
              <section className="caregiver-panel caregiver-history-panel">
                <div className="caregiver-section-heading">
                  <div>
                    <span className="caregiver-section-label">
                      MEDICATION ACTIVITY
                    </span>
                    <h2>Recent dose history</h2>
                    <p>Latest recorded medication activity.</p>
                  </div>

                  <div className="caregiver-history-count">
                    <ClipboardCheck size={17} />
                    {doses.length} records
                  </div>
                </div>

                {recentDoses.length === 0 ? (
                  <div className="caregiver-empty">
                    <ClipboardCheck size={28} />
                    <h3>No dose history available</h3>
                    <p>Medication activity will appear here.</p>
                  </div>
                ) : (
                  <div className="caregiver-table-wrapper">
                    <table className="caregiver-table">
                      <thead>
                        <tr>
                          <th>Medicine</th>
                          <th>Scheduled at</th>
                          <th>Taken at</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {recentDoses.slice(0, 10).map((dose) => {
                          const status = (
                            dose.status || "pending"
                          ).toLowerCase();

                          return (
                            <tr key={dose.id}>
                              <td>
                                <div className="caregiver-table-medicine">
                                  <div>
                                    <Pill size={17} />
                                  </div>
                                  <strong>
                                    {dose.medicine_name || "Medication"}
                                  </strong>
                                </div>
                              </td>

                              <td>
                                {formatDate(
                                  dose.scheduled_at ||
                                  dose.scheduled_time
                                )}
                              </td>

                              <td>
                                {formatDate(
                                  dose.taken_at || dose.action_time
                                )}
                              </td>

                              <td>
                                <span
                                  className={`dose-status ${status}`}
                                >
                                  <span />
                                  {status.charAt(0).toUpperCase() +
                                    status.slice(1)}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default CaregiverDashboard;
