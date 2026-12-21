
import ModuleHeader from "../components/ModuleHeader";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { driver } from "driver.js";
import "driver.js/dist/driver.css";

import {
  Users,
  TrendingUp,
  Clock,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  UserRound,
  CheckCircle,
  XCircle,
  Activity,
  CalendarDays,
  AlertCircle,
  HelpCircle,
} from "lucide-react";

import api from "../api/client";

function extractList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.patients)) return data.patients;
  return [];
}

function getPatientId(patient) {
  return (
    patient.patient_id ??
    patient.patient_profile_id ??
    patient.patient?.id ??
    patient.id
  );
}

function getPatientName(patient) {
  const user = patient.user || patient.patient?.user || {};

  return (
    patient.patient_name ||
    patient.name ||
    user.full_name ||
    [user.first_name, user.last_name].filter(Boolean).join(" ") ||
    user.username ||
    patient.username ||
    patient.email ||
    "Patient"
  );
}

function getPatientEmail(patient) {
  return (
    patient.email ||
    patient.user?.email ||
    patient.patient?.user?.email ||
    ""
  );
}

function getAdherenceValue(data) {
  const value = Number(
    data?.adherence_percent ??
      data?.adherence_percentage ??
      data?.percentage ??
      0
  );

  return Number.isFinite(value) ? value : 0;
}

function getDoseMedicineName(dose) {
  return (
    dose?.medicine_name ||
    dose?.schedule?.medicine_name ||
    dose?.schedule?.medicine?.name ||
    dose?.medicine?.name ||
    "Medicine"
  );
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString();
}

export default function CaregiverDashboard() {
  const [patients, setPatients] = useState([]);
  const [patientStats, setPatientStats] = useState([]);
  const [recentDoses, setRecentDoses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/caregiver/patients/");
      const patientList = extractList(response.data);

      setPatients(patientList);

      const results = await Promise.all(
        patientList.map(async (patient) => {
          const patientId = getPatientId(patient);

          if (patientId == null) {
            return {
              patient,
              adherence: null,
              doses: [],
              loadError: true,
            };
          }

          const [adherenceResult, dosesResult] =
            await Promise.allSettled([
              api.get(
                `/caregiver/patients/${patientId}/adherence/`
              ),
              api.get(
                `/caregiver/patients/${patientId}/doses/today/`
              ),
            ]);

          const adherenceData =
            adherenceResult.status === "fulfilled"
              ? adherenceResult.value.data
              : null;

          const doses =
            dosesResult.status === "fulfilled"
              ? extractList(dosesResult.value.data)
              : [];

          return {
            patient,
            patientId,
            adherence: adherenceData,
            doses,
            loadError:
              adherenceResult.status === "rejected" &&
              dosesResult.status === "rejected",
          };
        })
      );

      setPatientStats(results);

      const activity = results.flatMap((result) =>
        result.doses.map((dose) => ({
          ...dose,
          patientName: getPatientName(result.patient),
          patientId: result.patientId,
        }))
      );

      activity.sort((a, b) => {
        const dateA = new Date(
          a.logged_at || a.due_at || 0
        ).getTime();

        const dateB = new Date(
          b.logged_at || b.due_at || 0
        ).getTime();

        return dateB - dateA;
      });

      setRecentDoses(activity.slice(0, 8));
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load the caregiver dashboard. Please try again."
      );

      setPatients([]);
      setPatientStats([]);
      setRecentDoses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const summary = useMemo(() => {
    const allDoses = patientStats.flatMap(
      (item) => item.doses
    );

    const adherenceValues = patientStats
      .filter((item) => item.adherence != null)
      .map((item) => getAdherenceValue(item.adherence));

    const averageAdherence = adherenceValues.length
      ? adherenceValues.reduce(
          (sum, value) => sum + value,
          0
        ) / adherenceValues.length
      : null;

    return {
      patients: patients.length,
      averageAdherence,
      pending: allDoses.filter(
        (dose) => dose.status === "pending"
      ).length,
      skipped: allDoses.filter(
        (dose) => dose.status === "skipped"
      ).length,
      taken: allDoses.filter(
        (dose) => dose.status === "taken"
      ).length,
    };
  }, [patients, patientStats]);

  // Keep the chart percentage within the valid 0–100 range.
  const adherenceValue =
    summary.averageAdherence == null
      ? 0
      : Math.min(
          100,
          Math.max(0, summary.averageAdherence)
        );

  const remainingValue = 100 - adherenceValue;

  function startDashboardTour() {
    const steps = [
      {
        element: '[data-tour="caregiver-welcome"]',
        popover: {
          title: "Welcome to your Caregiver Dashboard",
          description:
            "This is your central workspace for monitoring patients who have granted you access. You can review medication adherence, track daily dose activity, and access individual patient information.",
          side: "bottom",
          align: "start",
        },
      },
      {
        element: '[data-tour="caregiver-refresh"]',
        popover: {
          title: "Refresh dashboard",
          description:
            "Use this button to reload your assigned patients, their adherence information, and today's dose activity.",
          side: "bottom",
        },
      },
      {
        element: '[data-tour="caregiver-metrics"]',
        popover: {
          title: "Caregiver overview",
          description:
            "These summary cards give you a quick overview of your assigned patients and their medication activity.",
          side: "bottom",
        },
      },
      {
        element: '[data-tour="caregiver-patient-count"]',
        popover: {
          title: "Assigned patients",
          description:
            "See how many patients currently have an active caregiver assignment with your account.",
          side: "bottom",
        },
      },
      {
        element: '[data-tour="caregiver-adherence"]',
        popover: {
          title: "Average adherence",
          description:
            "The circular chart displays average medication adherence across available patient reports. Green represents adherence, while grey represents the remaining percentage.",
          side: "bottom",
        },
      },
      {
        element: '[data-tour="caregiver-pending"]',
        popover: {
          title: "Pending doses",
          description:
            "This count shows doses that are still marked as pending across your assigned patients' schedules for today.",
          side: "bottom",
        },
      },
      {
        element: '[data-tour="caregiver-skipped"]',
        popover: {
          title: "Skipped doses",
          description:
            "Monitor doses marked as skipped today. This helps you identify medication activity that may need attention.",
          side: "bottom",
        },
      },
      {
        element: '[data-tour="caregiver-patient-overview"]',
        popover: {
          title: "Patient overview",
          description:
            "This section displays patient-level adherence and medication activity. Each patient has an individual summary.",
          side: "top",
          align: "start",
        },
      },
    ];

    if (patientStats.length > 0) {
      steps.push({
        element: '[data-tour="caregiver-patient-card"]',
        popover: {
          title: "Individual patient summary",
          description:
            "Each card displays the patient's name, account information, adherence percentage, and today's taken, pending, and skipped dose counts.",
          side: "bottom",
          align: "start",
        },
      });

      steps.push({
        element: '[data-tour="caregiver-patient-details"]',
        popover: {
          title: "View patient details",
          description:
            "Open an individual patient's details page to review their medication information and available patient activity.",
          side: "top",
        },
      });
    } else {
      steps.push({
        element: '[data-tour="caregiver-patient-empty"]',
        popover: {
          title: "No assigned patients yet",
          description:
            "When a patient approves your caregiver request, their information will appear here. You can use the Patients section to manage patient requests and assignments.",
          side: "top",
        },
      });
    }

    steps.push({
      element: '[data-tour="caregiver-dose-activity"]',
      popover: {
        title: "Today's patient dose activity",
        description:
          "This section displays the latest dose records returned for your assigned patients, including the patient, medicine, scheduled time, and dose status.",
        side: "top",
        align: "start",
      },
    });

    if (recentDoses.length > 0) {
      steps.push({
        element: '[data-tour="caregiver-dose-table"]',
        popover: {
          title: "Dose activity table",
          description:
            "Review the latest dose records in one place. The status column helps you distinguish taken, pending, and skipped doses.",
          side: "top",
        },
      });
    } else {
      steps.push({
        element: '[data-tour="caregiver-dose-empty"]',
        popover: {
          title: "No dose activity available",
          description:
            "When dose records become available for your assigned patients, their latest activity will appear in this section.",
          side: "top",
        },
      });
    }

    steps.push({
      element: '[data-tour="caregiver-disclaimer"]',
      popover: {
        title: "Patient data and privacy",
        description:
          "Patient information is displayed only for active caregiver assignments. The figures shown are based on data returned by the PillSync APIs.",
        side: "top",
      },
    });

    const tour = driver({
      showProgress: true,
      animate: true,
      smoothScroll: true,
      allowClose: true,
      overlayOpacity: 0.65,
      stagePadding: 8,
      stageRadius: 12,
      nextBtnText: "Next",
      prevBtnText: "Previous",
      doneBtnText: "Finish",
      steps,
    });

    tour.drive();
  }

  if (loading && patients.length === 0) {
    return (
      <section className="dashboard-content">
        <div className="caregiver-loading">
          <RefreshCw
            className="caregiver-spin"
            size={25}
          />
          <p>Loading your caregiver dashboard...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard-content">
      <div data-tour="caregiver-welcome">
        <ModuleHeader
          badge="CAREGIVER WORKSPACE"
          title="Caregiver Dashboard"
          description="Monitor medication adherence, track daily dose activity, and manage the patients who have granted you access."
          icon={Users}
          actions={
            <>
              <button
                type="button"
                className="refresh-button caregiver-refresh-button"
                onClick={startDashboardTour}
              >
                <HelpCircle size={16} />
                Guided Tour
              </button>

              <button
                type="button"
                className="refresh-button caregiver-refresh-button"
                data-tour="caregiver-refresh"
                onClick={loadDashboard}
                disabled={loading}
              >
                <RefreshCw
                  size={16}
                  className={loading ? "caregiver-spin" : ""}
                />
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </>
          }
        />
      </div>

      {error && (
        <div className="caregiver-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={loadDashboard}>Retry</button>
        </div>
      )}

      {!error && (
        <>
          <div
            className="caregiver-stats-grid"
            data-tour="caregiver-metrics"
          >
            {/* Assigned patients */}
            <div
              className="dashboard-panel caregiver-stat"
              data-tour="caregiver-patient-count"
            >
              <div className="caregiver-stat-icon blue">
                <Users size={21} />
              </div>

              <div>
                <span>Assigned patients</span>
                <h2>{summary.patients}</h2>
                <small>Patients with access</small>
              </div>
            </div>

            {/* Average adherence with donut chart */}
            <div
              className="dashboard-panel caregiver-stat caregiver-adherence-stat"
              data-tour="caregiver-adherence"
            >
              <div className="caregiver-adherence-heading">
                <div>
                  <span>Average adherence</span>
                  <small>Across available patient reports</small>
                </div>

                <TrendingUp size={21} />
              </div>

              <div className="caregiver-adherence-chart-layout">
                <div
                  className="caregiver-adherence-pie"
                  style={{
                    background:
                      summary.averageAdherence == null
                        ? "conic-gradient(#e5e7eb 0% 100%)"
                        : `conic-gradient(#16a34a 0% ${adherenceValue}%, #e5e7eb ${adherenceValue}% 100%)`,
                  }}
                  role="img"
                  aria-label={
                    summary.averageAdherence == null
                      ? "Average adherence unavailable"
                      : `Average adherence ${adherenceValue.toFixed(1)} percent`
                  }
                >
                  <div className="caregiver-adherence-pie-center">
                    <strong>
                      {summary.averageAdherence == null
                        ? "—"
                        : `${adherenceValue.toFixed(1)}%`}
                    </strong>

                    <span>Adherence</span>
                  </div>
                </div>

                <div className="caregiver-adherence-legend">
                  <div>
                    <span className="caregiver-legend-dot adherence" />

                    <div>
                      <strong>Adherence</strong>
                      <small>
                        {summary.averageAdherence == null
                          ? "Unavailable"
                          : `${adherenceValue.toFixed(1)}%`}
                      </small>
                    </div>
                  </div>

                  <div>
                    <span className="caregiver-legend-dot remaining" />

                    <div>
                      <strong>Remaining</strong>
                      <small>
                        {summary.averageAdherence == null
                          ? "Unavailable"
                          : `${remainingValue.toFixed(1)}%`}
                      </small>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Pending doses */}
            <div
              className="dashboard-panel caregiver-stat"
              data-tour="caregiver-pending"
            >
              <div className="caregiver-stat-icon orange">
                <Clock size={21} />
              </div>

              <div>
                <span>Pending doses</span>
                <h2>{summary.pending}</h2>
                <small>Today's patient schedules</small>
              </div>
            </div>

            {/* Skipped doses */}
            <div
              className="dashboard-panel caregiver-stat"
              data-tour="caregiver-skipped"
            >
              <div className="caregiver-stat-icon red">
                <AlertTriangle size={21} />
              </div>

              <div>
                <span>Skipped doses</span>
                <h2>{summary.skipped}</h2>
                <small>Marked skipped today</small>
              </div>
            </div>
          </div>

          {/* Patient overview */}
          <div
            className="dashboard-panel caregiver-section"
            data-tour="caregiver-patient-overview"
          >
            <div className="caregiver-section-heading">
              <div>
                <h2>Patient overview</h2>
                <p>
                  Adherence and medication activity by patient.
                </p>
              </div>

              <Link
                to="/app/patients"
                className="caregiver-view-link"
              >
                View all patients <ArrowRight size={15} />
              </Link>
            </div>

            {patientStats.length === 0 ? (
              <div
                className="caregiver-empty"
                data-tour="caregiver-patient-empty"
              >
                <Users size={38} />
                <h3>No assigned patients yet</h3>
                <p>
                  Once a patient approves your caregiver request,
                  their information will appear here.
                </p>

                <Link
                  to="/app/patients"
                  className="primary-button"
                >
                  Open Patients
                </Link>
              </div>
            ) : (
              <div className="caregiver-patient-grid">
                {patientStats.map((item, index) => {
                  const patient = item.patient;

                  const patientId =
                    item.patientId ?? getPatientId(patient);

                  const adherence =
                    item.adherence == null
                      ? null
                      : getAdherenceValue(item.adherence);

                  const doses = item.doses || [];

                  const taken = doses.filter(
                    (dose) => dose.status === "taken"
                  ).length;

                  const pending = doses.filter(
                    (dose) => dose.status === "pending"
                  ).length;

                  const skipped = doses.filter(
                    (dose) => dose.status === "skipped"
                  ).length;

                  return (
                    <article
                      className="caregiver-patient-card"
                      key={patientId ?? index}
                      data-tour={
                        index === 0
                          ? "caregiver-patient-card"
                          : undefined
                      }
                    >
                      <div className="caregiver-patient-top">
                        <div className="caregiver-patient-avatar">
                          <UserRound size={22} />
                        </div>

                        <div className="caregiver-patient-identity">
                          <h3>{getPatientName(patient)}</h3>
                          <p>
                            {getPatientEmail(patient) ||
                              "Patient account"}
                          </p>
                        </div>
                      </div>

                      <div className="caregiver-adherence-row">
                        <span>Adherence</span>

                        <strong>
                          {adherence == null
                            ? "Unavailable"
                            : `${adherence.toFixed(1)}%`}
                        </strong>
                      </div>

                      <div className="caregiver-progress-track">
                        <div
                          className="caregiver-progress-fill"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, adherence ?? 0)
                            )}%`,
                          }}
                        />
                      </div>

                      <div className="caregiver-dose-summary">
                        <span>
                          <CheckCircle size={14} /> {taken} taken
                        </span>

                        <span>
                          <Clock size={14} /> {pending} pending
                        </span>

                        <span>
                          <XCircle size={14} /> {skipped} skipped
                        </span>
                      </div>

                      {item.loadError && (
                        <p className="caregiver-data-warning">
                          Some patient data could not be loaded.
                        </p>
                      )}

                      {patientId != null ? (
                        <Link
                          to={`/app/patients/${patientId}`}
                          className="caregiver-card-link"
                          data-tour={
                            index === 0
                              ? "caregiver-patient-details"
                              : undefined
                          }
                        >
                          View patient details
                          <ArrowRight size={15} />
                        </Link>
                      ) : (
                        <span className="caregiver-data-warning">
                          Patient ID unavailable
                        </span>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Today's dose activity */}
          <div
            className="dashboard-panel caregiver-section"
            data-tour="caregiver-dose-activity"
          >
            <div className="caregiver-section-heading">
              <div>
                <h2>Today's patient dose activity</h2>
                <p>
                  Latest dose records returned for your assigned
                  patients.
                </p>
              </div>

              <CalendarDays size={20} />
            </div>

            {recentDoses.length === 0 ? (
              <div
                className="caregiver-empty compact"
                data-tour="caregiver-dose-empty"
              >
                <Activity size={30} />
                <p>
                  No dose activity is available for today.
                </p>
              </div>
            ) : (
              <div
                className="caregiver-table-scroll"
                data-tour="caregiver-dose-table"
              >
                <table className="caregiver-table">
                  <thead>
                    <tr>
                      <th>Patient</th>
                      <th>Medicine</th>
                      <th>Due time</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {recentDoses.map((dose, index) => (
                      <tr
                        key={
                          dose.id ??
                          `${dose.patientId}-${index}`
                        }
                      >
                        <td>{dose.patientName}</td>
                        <td>{getDoseMedicineName(dose)}</td>
                        <td>{formatDate(dose.due_at)}</td>
                        <td>
                          <span
                            className={`caregiver-dose-status ${
                              dose.status || "pending"
                            }`}
                          >
                            {dose.status || "Unknown"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p
            className="caregiver-disclaimer"
            data-tour="caregiver-disclaimer"
          >
            Patient information is displayed only for active caregiver
            assignments. Adherence and dose figures reflect the data
            returned by the current PillSync APIs.
          </p>
        </>
      )}
    </section>
  );
}
