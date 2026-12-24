import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  UserRound,
  Mail,
  Phone,
  MapPin,
  CalendarDays,
  Users,
  ShieldCheck,
  Pill,
  HeartPulse,
  ArrowLeft,
  Clock,
  FileText,
  AlertCircle,
  Activity,
  CheckCircle2,
  XCircle,
  Package,
  CalendarClock,
  TrendingUp,
} from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";

import { getAssignedPatientDetails } from "../services/profileService";
import {
  getPatientMedications,
  getAssignedPatientSchedules,
  getAssignedPatientDoses,
  getAssignedPatientAdherence,
  getAssignedPatientStock,
} from "../services/medicationService";

import { getPatientHealthConditions } from "../services/healthConditionService";

const formatDateTime = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatTime = (value) => {
  if (!value) return "Not specified";

  const [hours, minutes] = value.split(":");
  const date = new Date();

  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
  const formatAnalyticsPeriod = (period, startDate, endDate) => {
  const parseDate = (value) => {
    if (!value) return null;
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  };

  const start = parseDate(startDate);
  const end = parseDate(endDate);

  if (!start || !end) return "Date range unavailable";

  const options = {
    day: "numeric",
    month: "long",
    year: "numeric",
  };

  if (period === "daily") {
    return start.toLocaleDateString("en-IN", {
      weekday: "long",
      ...options,
    });
  }

  if (period === "weekly") {
    return `${start.toLocaleDateString("en-IN", options)} – ${end.toLocaleDateString("en-IN", options)}`;
  }

  return start.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
};
};
const formatAnalyticsPeriod = (period, startDate, endDate) => {
  const parseDate = (value) => {
    if (!value) return null;
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  };

  const start = parseDate(startDate);
  const end = parseDate(endDate);

  if (!start || !end) return "Date range unavailable";

  const options = {
    day: "numeric",
    month: "long",
    year: "numeric",
  };

  if (period === "daily") {
    return start.toLocaleDateString("en-IN", {
      weekday: "long",
      ...options,
    });
  }

  if (period === "weekly") {
    return `${start.toLocaleDateString("en-IN", options)} – ${end.toLocaleDateString("en-IN", options)}`;
  }

  return start.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
};

const getDoseStatus = (dose) => {
  const status = String(dose.status || "").toLowerCase();

  if (status === "pending" && dose.snoozed_until) {
    return "snoozed";
  }

  return status;
};

function AssignedPatientDetails() {
  const { patientId } = useParams();
  const navigate = useNavigate();

  const [patient, setPatient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");

  const [medications, setMedications] = useState([]);
  const [medicationLoading, setMedicationLoading] = useState(true);
  const [medicationError, setMedicationError] = useState("");

  const [conditions, setConditions] = useState([]);
  const [conditionLoading, setConditionLoading] = useState(true);
  const [conditionError, setConditionError] = useState("");

  // Caregiver monitoring states
  const [schedules, setSchedules] = useState([]);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState("");

  const [doses, setDoses] = useState([]);
  const [doseLoading, setDoseLoading] = useState(true);
  const [doseError, setDoseError] = useState("");
  const [dosePeriod, setDosePeriod] = useState("weekly");

  const [adherence, setAdherence] = useState(null);
  const [adherenceLoading, setAdherenceLoading] = useState(true);
  const [adherenceError, setAdherenceError] = useState("");
  const [adherencePeriod, setAdherencePeriod] = useState("monthly");
  const [adherenceDate, setAdherenceDate] = useState(() => {
  const today = new Date();
  const localDate = new Date(
    today.getTime() - today.getTimezoneOffset() * 60000
  );
  return localDate.toISOString().slice(0, 10);
});
  const [stock, setStock] = useState([]);
  const [stockLoading, setStockLoading] = useState(true);
  const [stockError, setStockError] = useState("");

  // Patient details
  useEffect(() => {
    const fetchPatientDetails = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getAssignedPatientDetails(patientId);
        setPatient(data);
      } catch (err) {
        setError(
          err.response?.data?.detail ||
            "Failed to load patient details."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchPatientDetails();
  }, [patientId]);

  // Medication list
  useEffect(() => {
    const fetchMedications = async () => {
      try {
        setMedicationLoading(true);
        setMedicationError("");

        const data = await getPatientMedications(patientId);
        setMedications(data);
      } catch (err) {
        setMedicationError(
          err.response?.data?.detail ||
            "Failed to load patient medications."
        );
      } finally {
        setMedicationLoading(false);
      }
    };

    fetchMedications();
  }, [patientId]);

  // Health conditions
  useEffect(() => {
    const fetchConditions = async () => {
      try {
        setConditionLoading(true);
        setConditionError("");

        const data = await getPatientHealthConditions(patientId);
        setConditions(data);
      } catch (err) {
        setConditionError(
          err.response?.data?.detail ||
            "Failed to load patient health conditions."
        );
      } finally {
        setConditionLoading(false);
      }
    };

    fetchConditions();
  }, [patientId]);

  // Medication schedules
  useEffect(() => {
    const fetchSchedules = async () => {
      try {
        setScheduleLoading(true);
        setScheduleError("");

        const data = await getAssignedPatientSchedules(patientId);
        setSchedules(data);
      } catch (err) {
        setScheduleError(
          err.response?.data?.detail ||
            "Failed to load medication schedules."
        );
      } finally {
        setScheduleLoading(false);
      }
    };

    fetchSchedules();
  }, [patientId]);

  // Dose history
  useEffect(() => {
    const fetchDoses = async () => {
      try {
        setDoseLoading(true);
        setDoseError("");

        const data = await getAssignedPatientDoses(
          patientId,
          null,
          dosePeriod
        );

        setDoses(data);
      } catch (err) {
        setDoseError(
          err.response?.data?.detail ||
            "Failed to load dose history."
        );
      } finally {
        setDoseLoading(false);
      }
    };

    fetchDoses();
  }, [patientId, dosePeriod]);

  // Adherence analytics
  useEffect(() => {
    const fetchAdherence = async () => {
      try {
        setAdherenceLoading(true);
        setAdherenceError("");

        const data = await getAssignedPatientAdherence(
          patientId,
          adherencePeriod,
          adherenceDate
        );

        setAdherence(data);
      } catch (err) {
        setAdherenceError(
          err.response?.data?.detail ||
            "Failed to load adherence analytics."
        );
      } finally {
        setAdherenceLoading(false);
      }
    };

    fetchAdherence();
  }, [patientId, adherencePeriod, adherenceDate]);

  // Medication stock
  useEffect(() => {
    const fetchStock = async () => {
      try {
        setStockLoading(true);
        setStockError("");

        const data = await getAssignedPatientStock(patientId);
        setStock(data);
      } catch (err) {
        setStockError(
          err.response?.data?.detail ||
            "Failed to load medication stock."
        );
      } finally {
        setStockLoading(false);
      }
    };

    fetchStock();
  }, [patientId]);

  if (loading) {
    return (
      <DashboardLayout
        title="Patient Details"
        subtitle="Assigned patient information"
      >
        <div className="patient-details-state">
          Loading patient details...
        </div>
      </DashboardLayout>
    );
  }

  if (error || !patient) {
    return (
      <DashboardLayout
        title="Patient Details"
        subtitle="Unable to access patient information"
      >
        <div className="patient-details-error">
          <AlertCircle size={32} />
          <h3>Unable to Load Patient</h3>
          <p>{error || "Patient information is unavailable."}</p>

          <button
            className="btn-primary"
            onClick={() => navigate("/caregiver/dashboard")}
          >
            <ArrowLeft size={16} />
            Back to Dashboard
          </button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Patient Details"
      subtitle="View your assigned patient's healthcare information"
    >
      {/* Patient Header */}
      <section className="patient-details-banner">
        <div className="patient-details-identity">
          <div className="patient-details-avatar">
            <UserRound size={34} />
          </div>

          <div>
            <span className="patient-details-label">
              ASSIGNED PATIENT
            </span>

            <h2>{patient.full_name}</h2>

            <p>Patient ID: #{patient.id}</p>
          </div>
        </div>

        <div className="patient-details-access">
          <ShieldCheck size={17} />
          Read-only access
        </div>
      </section>

      {/* Summary Cards */}
      <section className="patient-summary-grid">
        <div className="patient-summary-card">
          <div className="patient-summary-icon blue">
            <UserRound size={22} />
          </div>
          <div>
            <span>Patient ID</span>
            <h3>#{patient.id}</h3>
          </div>
        </div>

        <div className="patient-summary-card">
          <div className="patient-summary-icon teal">
            <Pill size={22} />
          </div>
          <div>
            <span>Total Medications</span>
            <h3>
              {medicationLoading
                ? "..."
                : medicationError
                  ? "â€”"
                  : medications.length}
            </h3>
          </div>
        </div>

        <div className="patient-summary-card">
          <div className="patient-summary-icon purple">
            <HeartPulse size={22} />
          </div>
          <div>
            <span>Health Conditions</span>
            <h3>
              {conditionLoading
                ? "..."
                : conditionError
                  ? "â€”"
                  : conditions.length}
            </h3>
          </div>
        </div>
      </section>

      {/* Patient monitoring tabs */}
      <nav className="patient-monitoring-tabs" aria-label="Patient information sections">
        {[
          { id: "overview", label: "Overview" },
          { id: "medications", label: "Medications" },
          { id: "schedules", label: "Schedules" },
          { id: "history", label: "Dose History" },
          { id: "adherence", label: "Adherence" },
          { id: "stock", label: "Stock" },
          { id: "conditions", label: "Health Conditions" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`patient-monitoring-tab ${
              activeTab === tab.id ? "active" : ""
            }`}
            aria-current={activeTab === tab.id ? "page" : undefined}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === "overview" && (
        /* Personal Information */
      <section className="patient-details-section">
        <div className="patient-details-section-heading">
          <div className="patient-details-heading-icon">
            <UserRound size={21} />
          </div>

          <div>
            <h3>Personal Information</h3>
            <p>Patient's registered personal details</p>
          </div>
        </div>

        <div className="patient-personal-grid">
          <div className="patient-detail-item">
            <span><UserRound size={16} /> Full Name</span>
            <strong>{patient.full_name || "Not provided"}</strong>
          </div>

          <div className="patient-detail-item">
            <span><Mail size={16} /> Email Address</span>
            <strong>{patient.email || "Not provided"}</strong>
          </div>

          <div className="patient-detail-item">
            <span><Phone size={16} /> Phone Number</span>
            <strong>{patient.phone || "Not provided"}</strong>
          </div>

          <div className="patient-detail-item">
            <span><CalendarDays size={16} /> Date of Birth</span>
            <strong>{patient.date_of_birth || "Not provided"}</strong>
          </div>

          <div className="patient-detail-item">
            <span><Users size={16} /> Gender</span>
            <strong>{patient.gender || "Not provided"}</strong>
          </div>

          <div className="patient-detail-item">
            <span><MapPin size={16} /> Address</span>
            <strong>{patient.address || "Not provided"}</strong>
          </div>

          <div className="patient-detail-item full-width">
            <span><Phone size={16} /> Emergency Contact</span>
            <strong>{patient.emergency_contact || "Not provided"}</strong>
          </div>
        </div>
      </section>

      )}

      {activeTab === "medications" && (
        /* Medications */
      <section className="patient-details-section">
        <div className="patient-details-section-heading">
          <div className="patient-details-heading-icon medication">
            <Pill size={21} />
          </div>

          <div>
            <h3>Patient Medication List</h3>
            <p>Prescribed medication information</p>
          </div>

          {!medicationLoading && !medicationError && (
            <span className="patient-section-count">
              {medications.length}{" "}
              {medications.length === 1 ? "Medicine" : "Medicines"}
            </span>
          )}
        </div>

        {medicationLoading ? (
          <div className="patient-details-state">
            Loading medications...
          </div>
        ) : medicationError ? (
          <div className="patient-details-inline-error">
            <AlertCircle size={17} />
            {medicationError}
          </div>
        ) : medications.length === 0 ? (
          <div className="patient-details-empty">
            <Pill size={30} />
            <h4>No Medications Found</h4>
            <p>No medications have been added by this patient yet.</p>
          </div>
        ) : (
          <div className="patient-medication-grid">
            {medications.map((medication) => (
              <article
                className="patient-medication-card"
                key={medication.id}
              >
                <div className="patient-medication-title">
                  <div className="patient-medication-icon">
                    <Pill size={20} />
                  </div>

                  <div>
                    <h4>{medication.medicine_name}</h4>
                    <span>{medication.dosage}</span>
                  </div>
                </div>

                <div className="patient-medication-info">
                  <div>
                    <Clock size={16} />
                    <span>Frequency</span>
                    <strong>{medication.frequency || "Not specified"}</strong>
                  </div>

                  <div>
                    <CalendarDays size={16} />
                    <span>Start Date</span>
                    <strong>{medication.start_date || "Not specified"}</strong>
                  </div>

                  <div>
                    <CalendarDays size={16} />
                    <span>End Date</span>
                    <strong>{medication.end_date || "Not specified"}</strong>
                  </div>

                  <div>
                    <FileText size={16} />
                    <span>Instructions</span>
                    <strong>
                      {medication.instructions || "None provided"}
                    </strong>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      )}

      {activeTab === "schedules" && (
        /* Medication Schedules */
      <section className="patient-details-section">
        <div className="patient-details-section-heading">
          <div className="patient-details-heading-icon medication">
            <CalendarClock size={21} />
          </div>

          <div>
            <h3>Medication Schedules</h3>
            <p>Scheduled medication timings for this patient</p>
          </div>

          {!scheduleLoading && !scheduleError && (
            <span className="patient-section-count">
              {schedules.length} Schedules
            </span>
          )}
        </div>

        {scheduleLoading ? (
          <div className="patient-details-state">
            Loading schedules...
          </div>
        ) : scheduleError ? (
          <div className="patient-details-inline-error">
            <AlertCircle size={17} />
            {scheduleError}
          </div>
        ) : schedules.length === 0 ? (
          <div className="patient-details-empty">
            <CalendarClock size={30} />
            <h4>No Schedules Found</h4>
            <p>No medication schedules are available.</p>
          </div>
        ) : (
          <div className="monitoring-list">
            {schedules.map((schedule, index) => (
              <article
                className="monitoring-list-item"
                key={`${schedule.medication_id}-${schedule.scheduled_time}-${index}`}
              >
                <div className="monitoring-item-icon">
                  <Clock size={19} />
                </div>

                <div className="monitoring-item-main">
                  <strong>{schedule.medicine_name}</strong>
                  <span>
                    {schedule.dosage} Â· {formatTime(schedule.scheduled_time)}
                  </span>
                </div>


                <span
                  className={`monitoring-status ${
                    schedule.is_active ? "status-active" : "status-inactive"
                  }`}
                >
                  {schedule.is_active ? "Active" : "Inactive"}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>

      )}


      {activeTab === "history" && (
        /* Dose History */
      <section className="patient-details-section">
        <div className="patient-monitoring-heading">
          <div className="patient-details-section-heading">
            <div className="patient-details-heading-icon">
              <Activity size={21} />
            </div>

            <div>
              <h3>Dose History</h3>
              <p>Patient's recorded medication dose activity</p>
            </div>
          </div>

          <select
            className="monitoring-period-select"
            value={dosePeriod}
            onChange={(event) => setDosePeriod(event.target.value)}
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>

        {doseLoading ? (
          <div className="patient-details-state">
            Loading dose history...
          </div>
        ) : doseError ? (
          <div className="patient-details-inline-error">
            <AlertCircle size={17} />
            {doseError}
          </div>
        ) : doses.length === 0 ? (
          <div className="patient-details-empty">
            <Activity size={30} />
            <h4>No Dose Records Found</h4>
            <p>No dose records are available for this period.</p>
          </div>
        ) : (
          <div className="monitoring-list">
            {doses.map((dose) => {
              const status = getDoseStatus(dose);

              return (
                <article className="monitoring-list-item" key={dose.id}>
                  <div className="monitoring-item-icon">
                    <Pill size={19} />
                  </div>

                  <div className="monitoring-item-main">
                    <strong>{dose.medicine_name || "Medication"}</strong>
                    <span>
                      {dose.dosage || "Dosage not available"} Â·{" "}
                      {formatDateTime(dose.scheduled_datetime)}
                    </span>

                    {status === "taken" && dose.taken_at && (
                      <small>Taken at: {formatDateTime(dose.taken_at)}</small>
                    )}

                    {status === "snoozed" && dose.snoozed_until && (
                      <small>
                        Snoozed until: {formatDateTime(dose.snoozed_until)}
                      </small>
                    )}
                  </div>

                  <span className={`monitoring-status status-${status}`}>
                    {status === "taken" && <CheckCircle2 size={13} />}
                    {status === "missed" && <XCircle size={13} />}
                    {status === "pending" && <Clock size={13} />}
                    {status === "snoozed" && <Clock size={13} />}
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </span>
                </article>
              );
            })}
          </div>
        )}
      </section>

      )}

            {activeTab === "adherence" && (
        <section className="patient-details-section">
          <div className="patient-monitoring-heading">
          <div className="adherence-filter-controls">
            <select
              className="monitoring-period-select"
              value={adherencePeriod}
              onChange={(event) =>
                setAdherencePeriod(event.target.value)
              }
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>

            <input
              type="date"
              className="monitoring-date-input"
              value={adherenceDate}
              max={new Date().toLocaleDateString("en-CA")}
              onChange={(event) => setAdherenceDate(event.target.value)}
            />
          </div>
        </div>

        {adherenceLoading ? (
          <div className="patient-details-state">
            Loading adherence analytics...
          </div>
        ) : adherenceError ? (
          <div className="patient-details-inline-error">
            <AlertCircle size={17} />
            {adherenceError}
          </div>
        ) : adherence ? (
          <>
            <div className="adherence-overview">
              <div className="adherence-percentage">
                <span>Adherence Rate</span>
                <strong>
                  {Number(adherence.adherence_percentage || 0).toFixed(2)}%
                </strong>
                <small className="adherence-period-description">
  Showing {adherencePeriod} report
</small>

<strong className="adherence-period-date">
  {formatAnalyticsPeriod(
    adherencePeriod,
    adherence.start_date,
    adherence.end_date
  )}
</strong>
              </div>

              <div className="adherence-metrics">
                <div>
                  <span>Total Doses</span>
                  <strong>{adherence.total_doses ?? 0}</strong>
                </div>

                <div>
                  <span>Completed</span>
                  <strong>{adherence.completed_doses ?? 0}</strong>
                </div>

                <div>
                  <span>Pending</span>
                  <strong>{adherence.pending_doses ?? 0}</strong>
                </div>
              </div>
            </div>

            <div className="adherence-status-grid">
              <div className="adherence-status-card taken">
                <CheckCircle2 size={19} />
                <span>Taken</span>
                <strong>{adherence.taken_doses ?? 0}</strong>
              </div>

              <div className="adherence-status-card missed">
                <XCircle size={19} />
                <span>Missed</span>
                <strong>{adherence.missed_doses ?? 0}</strong>
              </div>

              <div className="adherence-status-card pending">
                <Clock size={19} />
                <span>Pending</span>
                <strong>{adherence.pending_doses ?? 0}</strong>
              </div>
            </div>

            <p className="monitoring-note">
              {adherence.message ||
                "Adherence is calculated from completed medication doses."}
            </p>
          </>
        ) : (
          <div className="patient-details-empty">
            <TrendingUp size={30} />
            <h4>Analytics Unavailable</h4>
            <p>No adherence information is available.</p>
          </div>
        )}
      </section>

      )}

      {activeTab === "stock" && (
        /* Stock Monitoring */
      <section className="patient-details-section">
        <div className="patient-details-section-heading">
          <div className="patient-details-heading-icon medication">
            <Package size={21} />
          </div>

          <div>
            <h3>Medication Stock Monitoring</h3>
            <p>Current stock quantities and low-stock status</p>
          </div>

          {!stockLoading && !stockError && (
            <span className="patient-section-count">
              {stock.length} Medicines
            </span>
          )}
        </div>

        {stockLoading ? (
          <div className="patient-details-state">
            Loading stock information...
          </div>
        ) : stockError ? (
          <div className="patient-details-inline-error">
            <AlertCircle size={17} />
            {stockError}
          </div>
        ) : stock.length === 0 ? (
          <div className="patient-details-empty">
            <Package size={30} />
            <h4>No Stock Information</h4>
            <p>No medication stock records are available.</p>
          </div>
        ) : (
          <div className="monitoring-list">
            {stock.map((item) => {
              const configured = item.stock_quantity !== null &&
                item.stock_quantity !== undefined;

              return (
                <article
                  className="monitoring-list-item"
                  key={item.medication_id}
                >
                  <div className="monitoring-item-icon">
                    <Package size={19} />
                  </div>

                  <div className="monitoring-item-main">
                    <strong>{item.medicine_name}</strong>

                    <span>
                      Stock:{" "}
                      {configured
                        ? `${item.stock_quantity} ${item.stock_unit || ""}`
                        : "Not configured"}
                    </span>

                    {item.low_stock_threshold !== null &&
                      item.low_stock_threshold !== undefined && (
                        <small>
                          Low-stock threshold: {item.low_stock_threshold}{" "}
                          {item.stock_unit || ""}
                        </small>
                      )}
                  </div>

                  <span
                    className={`monitoring-status ${
                      !configured
                        ? "status-inactive"
                        : item.is_low_stock
                          ? "status-missed"
                          : "status-active"
                    }`}
                  >
                    {!configured
                      ? "Not configured"
                      : item.is_low_stock
                        ? "Low stock"
                        : "Available"}
                  </span>
                </article>
              );
            })}
          </div>
        )}
      </section>

      )}

      {activeTab === "conditions" && (
        /* Health Conditions */
      <section className="patient-details-section">
        <div className="patient-details-section-heading">
          <div className="patient-details-heading-icon condition">
            <HeartPulse size={21} />
          </div>

          <div>
            <h3>Patient Health Conditions</h3>
            <p>Recorded health conditions and diagnosis details</p>
          </div>

          {!conditionLoading && !conditionError && (
            <span className="patient-section-count">
              {conditions.length}{" "}
              {conditions.length === 1 ? "Condition" : "Conditions"}
            </span>
          )}
        </div>

        {conditionLoading ? (
          <div className="patient-details-state">
            Loading health conditions...
          </div>
        ) : conditionError ? (
          <div className="patient-details-inline-error">
            <AlertCircle size={17} />
            {conditionError}
          </div>
        ) : conditions.length === 0 ? (
          <div className="patient-details-empty">
            <HeartPulse size={30} />
            <h4>No Health Conditions Found</h4>
            <p>
              No health conditions have been added by this patient yet.
            </p>
          </div>
        ) : (
          <div className="patient-condition-grid">
            {conditions.map((condition) => (
              <article
                className="patient-condition-card"
                key={condition.id}
              >
                <div className="patient-condition-title">
                  <div className="patient-condition-icon">
                    <HeartPulse size={20} />
                  </div>

                  <h4>{condition.condition_name}</h4>
                </div>

                <div className="patient-condition-info">
                  <span>
                    <CalendarDays size={15} />
                    Diagnosis Date
                  </span>

                  <strong>
                    {condition.diagnosis_date || "Not provided"}
                  </strong>
                </div>

                <div className="patient-condition-description">
                  <span>Description</span>
                  <p>
                    {condition.description || "No description provided."}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      )}

      {/* Back Button */}
      <div className="patient-details-footer">
        <button
          className="btn-secondary"
          onClick={() => navigate("/caregiver/dashboard")}
        >
          <ArrowLeft size={17} />
          Back to Caregiver Dashboard
        </button>
      </div>
    </DashboardLayout>
  );
}

export default AssignedPatientDetails;
