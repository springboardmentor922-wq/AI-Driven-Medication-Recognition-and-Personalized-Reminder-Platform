import ModuleHeader from "../components/ModuleHeader";
import React, { useEffect, useMemo, useState } from "react";
import { Download, FileText, Printer, RefreshCw } from "lucide-react";
import api from "../api/client";

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.patients)) return data.patients;
  if (Array.isArray(data?.doses)) return data.doses;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

const getPatientId = (patient) =>
  patient.patient_id ??
  patient.patient_profile_id ??
  patient.patient?.id ??
  patient.id;

const getPatientName = (patient) => {
  if (patient.patient_name) return patient.patient_name;
  if (patient.name) return patient.name;

  const user = patient.user || patient.patient?.user || {};
  const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();

  return (
    fullName ||
    user.full_name ||
    patient.patient?.username ||
    user.username ||
    user.email ||
    "Patient"
  );
};

const getPatientEmail = (patient) =>
  patient.patient_email ||
  patient.email ||
  patient.user?.email ||
  patient.patient?.user?.email ||
  "Not available";

const getDoseList = extractList;

const getAdherence = (data) => {
  const value =
    data?.adherence_percent ??
    data?.adherence_percentage ??
    data?.percentage ??
    0;

  return Math.max(0, Math.min(100, Number(value) || 0));
};

const getDoseStatus = (dose) => {
  const status = String(dose.status || "pending").toLowerCase();
  return ["taken", "skipped", "pending"].includes(status)
    ? status
    : "pending";
};

const getMedicineName = (dose) =>
  dose.medicine_name ||
  dose.schedule?.medicine?.name ||
  dose.medicine?.name ||
  "Medicine";

const getDueTime = (dose) => {
  const value = dose.due_at || dose.scheduled_at || dose.time;

  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function Reports() {
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [adherence, setAdherence] = useState(null);
  const [doses, setDoses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const selectedPatient = patients.find(
    (patient) => String(getPatientId(patient)) === String(selectedPatientId)
  );

  const loadPatients = async () => {
    const response = await api.get("/caregiver/patients/");
    return extractList(response.data);
  };

const loadPatientReport = async (patientId) => {
  const [adherenceResponse, dosesResponse] = await Promise.all([
    api.get(`/caregiver/patients/${patientId}/adherence/`),
    api.get(`/caregiver/patients/${patientId}/doses/today/`),
  ]);

  const adherenceData = adherenceResponse.data;
  const doseData = getDoseList(dosesResponse.data);

  console.log("REPORT PATIENT ID:", patientId);
  console.log("REPORT ADHERENCE DATA:", adherenceData);
  console.log("REPORT DOSES DATA:", doseData);

  setAdherence(adherenceData);
  setDoses(doseData);
};

  const loadReport = async () => {
    setLoading(true);
    setError("");

    try {
      const patientList = await loadPatients();
      setPatients(patientList);

      if (patientList.length === 0) {
        setSelectedPatientId("");
        setAdherence(null);
        setDoses([]);
        return;
      }

      const currentId = patientList.some(
        (patient) => String(getPatientId(patient)) === String(selectedPatientId)
      )
        ? selectedPatientId
        : String(getPatientId(patientList[0]));

      setSelectedPatientId(currentId);
      await loadPatientReport(currentId);
    } catch (err) {
      console.error("Caregiver reports error:", err);
      setError(
        err.response?.data?.detail ||
          "Unable to load reports. Please check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
    // Initial report loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePatientChange = async (event) => {
    const patientId = event.target.value;

    setSelectedPatientId(patientId);
    setLoading(true);
    setError("");
    setAdherence(null);
    setDoses([]);

    try {
      await loadPatientReport(patientId);
    } catch (err) {
      console.error("Patient report error:", err);
      setError("Unable to load this patient's report.");
    } finally {
      setLoading(false);
    }
  };

const stats = useMemo(() => {
  const taken = doses.filter(
    (dose) => getDoseStatus(dose) === "taken"
  ).length;

  const skipped = doses.filter(
    (dose) => getDoseStatus(dose) === "skipped"
  ).length;

  const pending = doses.filter(
    (dose) => getDoseStatus(dose) === "pending"
  ).length;

  return {
    taken,
    skipped,
    pending,
    total: doses.length,
    adherence: getAdherence(adherence),

    // Overall adherence API figures
    eligibleDoses: Number(adherence?.eligible_doses ?? 0),
    overallTaken: Number(adherence?.taken ?? 0),
    overallSkipped: Number(adherence?.skipped ?? 0),
    overallPending: Number(adherence?.pending ?? 0),
  };
}, [doses, adherence]);

  const exportCSV = async () => {
  const rows = [
    ["Caregiver Medication Report"],
    ["Patient", selectedPatient ? getPatientName(selectedPatient) : ""],
    ["Email", selectedPatient ? getPatientEmail(selectedPatient) : ""],
    ["Report date", new Date().toLocaleDateString()],
    ["Overall adherence (%)", stats.adherence],
    [],
    ["Medicine", "Due Time", "Status"],
    ...doses.map((dose) => [
      getMedicineName(dose),
      getDueTime(dose),
      getDoseStatus(dose),
    ]),
  ];

  const csv = rows
    .map((row) =>
      row
        .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `PillSync_Report_${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;

  link.click();
  URL.revokeObjectURL(url);

  // Record the caregiver report download.
  try {
    await api.post("/activity/report-download/", {
      report_type: "caregiver_patient",
      format: "csv",
      patient_id: selectedPatientId,
    });
  } catch (err) {
    console.error("Caregiver report download audit failed:", err);
  }
};

  return (
    <div className="dashboard-content caregiver-reports">
      <ModuleHeader
  badge="CAREGIVER WORKSPACE"
  title="Patient Reports"
  description="Review medication adherence, monitor daily dose activity, and generate reports for your assigned patients."
  icon={FileText}
  actions={
    <button
      type="button"
      className="refresh-button caregiver-refresh-button"
      onClick={loadReport}
      disabled={loading}
    >
      <RefreshCw
        size={16}
        className={loading ? "caregiver-spin" : ""}
      />
      {loading ? "Refreshing..." : "Refresh"}
    </button>
  }
/>

      {error && (
        <div className="caregiver-report-error">
          {error}
          <button onClick={loadReport}>Retry</button>
        </div>
      )}

      {patients.length === 0 && !loading ? (
        <div className="dashboard-panel caregiver-report-empty">
          <FileText size={34} />
          <h3>No assigned patients</h3>
          <p>
            Reports will appear here after a patient approves your caregiver
            request.
          </p>
        </div>
      ) : (
        <>
          <section className="dashboard-panel caregiver-report-filter">
            <div>
              <label htmlFor="report-patient">Select patient</label>
              <select
                id="report-patient"
                value={selectedPatientId}
                onChange={handlePatientChange}
                disabled={loading}
              >
                {patients.map((patient, index) => (
                  <option
                    key={getPatientId(patient) ?? index}
                    value={getPatientId(patient)}
                  >
                    {getPatientName(patient)}
                  </option>
                ))}
              </select>
            </div>

            <div className="caregiver-report-actions">
              <button
                className="secondary-button"
                onClick={() => window.print()}
                disabled={!selectedPatient || loading}
              >
                <Printer size={16} />
                Print
              </button>

              <button
                className="primary-button"
                onClick={exportCSV}
                disabled={!selectedPatient || loading}
              >
                <Download size={16} />
                Export CSV
              </button>
            </div>
          </section>

          {selectedPatient && (
            <section className="dashboard-panel caregiver-report-patient">
              <div className="caregiver-report-avatar">
                {getPatientName(selectedPatient).charAt(0).toUpperCase()}
              </div>

              <div>
                <h3>{getPatientName(selectedPatient)}</h3>
                <p>{getPatientEmail(selectedPatient)}</p>
                <span>Report date: {new Date().toLocaleDateString()}</span>
              </div>
            </section>
          )}

          {loading ? (
            <p>Loading selected patient's report...</p>
          ) : (
            <>
              <div className="caregiver-report-stats">
                <div className="dashboard-panel caregiver-report-stat">
                  <span>Overall adherence</span>
                  <strong>{stats.adherence.toFixed(1)}%</strong>
                  <small>Reported by adherence API</small>
                </div>

                <div className="dashboard-panel caregiver-report-stat">
                  <span>Doses taken today</span>
                  <strong>{stats.taken}</strong>
                  <small>Marked as taken</small>
                </div>

                <div className="dashboard-panel caregiver-report-stat">
                  <span>Pending doses</span>
                  <strong>{stats.pending}</strong>
                  <small>Awaiting action</small>
                </div>

                <div className="dashboard-panel caregiver-report-stat">
                  <span>Skipped doses</span>
                  <strong>{stats.skipped}</strong>
                  <small>Marked as skipped</small>
                </div>
              </div>

              <section className="dashboard-panel caregiver-report-table-panel">
                <div className="caregiver-report-section-heading">
                  <div>
                    <h2>Today's medication activity</h2>
                    <p>Scheduled doses and their current status.</p>
                  </div>
                  <span>{stats.total} doses</span>
                </div>

                {doses.length === 0 ? (
                  <div className="caregiver-report-empty">
                    <p>No scheduled doses found for today.</p>
                  </div>
                ) : (
                  <div className="caregiver-report-table-wrap">
                    <table className="caregiver-report-table">
                      <thead>
                        <tr>
                          <th>Medicine</th>
                          <th>Due time</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {doses.map((dose, index) => {
                          const status = getDoseStatus(dose);

                          return (
                            <tr key={dose.id ?? index}>
                              <td>{getMedicineName(dose)}</td>
                              <td>{getDueTime(dose)}</td>
                              <td>
                                <span
                                  className={`caregiver-dose-status ${status}`}
                                >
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

              <div className="caregiver-report-note">
                <FileText size={18} />
                <p>
                  This report displays the adherence summary returned by the
                  backend and today's scheduled dose activity. It is an
                  informational tracking report, not a medical assessment.
                </p>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
