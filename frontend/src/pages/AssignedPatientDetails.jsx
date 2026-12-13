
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
  ClipboardList,
  ArrowLeft,
  Clock,
  FileText,
  AlertCircle,
} from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";

import { getAssignedPatientDetails } from "../services/profileService";
import { getPatientMedications } from "../services/medicationService";
import { getPatientHealthConditions } from "../services/healthConditionService";

function AssignedPatientDetails() {
  const { patientId } = useParams();
  const navigate = useNavigate();

  const [patient, setPatient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [medications, setMedications] = useState([]);
  const [medicationLoading, setMedicationLoading] = useState(true);
  const [medicationError, setMedicationError] = useState("");

  const [conditions, setConditions] = useState([]);
  const [conditionLoading, setConditionLoading] = useState(true);
  const [conditionError, setConditionError] = useState("");

  useEffect(() => {
    const fetchPatientDetails = async () => {
      try {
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

            <p>
              Patient ID: #{patient.id}
            </p>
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
              {medicationLoading ? "..." : medicationError ? "—" : medications.length}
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
              {conditionLoading ? "..." : conditionError ? "—" : conditions.length}
            </h3>
          </div>
        </div>
      </section>

      {/* Personal Information */}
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

      {/* Medications */}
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
              {medications.length} {medications.length === 1 ? "Medicine" : "Medicines"}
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

      {/* Health Conditions */}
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
              {conditions.length} {conditions.length === 1 ? "Condition" : "Conditions"}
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
