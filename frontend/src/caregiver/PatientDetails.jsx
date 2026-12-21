
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ModuleHeader from "../components/ModuleHeader";

import {
  ArrowLeft,
  UserRound,
  Pill,
  Clock,
  Activity,
  RefreshCw,
  Package,
  CalendarDays,
  TrendingDown,
  AlertTriangle,
  History,
  Users,
} from "lucide-react";

import api from "../api/client";

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.patients)) return data.patients;
  return [];
}

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatTime(value) {
  if (!value) return "Time unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTransactionType(value) {
  if (!value) return "Unknown";

  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function StatusBadge({ status }) {
  const normalized = (status || "unknown").toLowerCase();

  return (
    <span className={`patient-status-badge status-${normalized}`}>
      {normalized.charAt(0).toUpperCase() + normalized.slice(1)}
    </span>
  );
}

function StockStatus({ prediction }) {
  if (prediction?.low_stock) {
    return <StatusBadge status="low" />;
  }

  if (Number(prediction?.remaining_stock) <= 0) {
    return <StatusBadge status="critical" />;
  }

  return <StatusBadge status="active" />;
}

export default function PatientDetails() {
  const { patientId } = useParams();

  const [patient, setPatient] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [doses, setDoses] = useState([]);
  const [adherence, setAdherence] = useState(null);

  // Refill Engine data
  const [refillPredictions, setRefillPredictions] = useState([]);
  const [stockTransactions, setStockTransactions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function loadPatientDetails(isRefresh = false) {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      // Step 1: Find this caregiver's assignment for the patient.
      const assignmentResponse = await api.get("/caregiver/patients/");
      const assignments = getList(assignmentResponse.data);

      const selectedPatient = assignments.find(
        (item) => String(item.patient_id) === String(patientId)
      );

      if (!selectedPatient) {
        setPatient(null);
        setMedicines([]);
        setDoses([]);
        setAdherence(null);
        setRefillPredictions([]);
        setStockTransactions([]);

        setError(
          "This patient is not connected to your caregiver account."
        );
        return;
      }

      setPatient(selectedPatient);

      // Step 2: Check assignment status.
      if (selectedPatient.status !== "active") {
        setMedicines([]);
        setDoses([]);
        setAdherence(null);
        setRefillPredictions([]);
        setStockTransactions([]);

        setError(
          "Your access request is still pending. Patient details will be available after the patient approves your request."
        );
        return;
      }

      // Step 3: Fetch patient details and Refill Engine data.
      const [
        medicineResponse,
        doseResponse,
        adherenceResponse,
        predictionResponse,
        transactionResponse,
      ] = await Promise.all([
        api.get(`/caregiver/patients/${patientId}/medicines/`),
        api.get(`/caregiver/patients/${patientId}/doses/today/`),
        api.get(`/caregiver/patients/${patientId}/adherence/`),
        api.get(
          `/caregiver/patients/${patientId}/refills/predictions/`
        ),
        api.get(
          `/caregiver/patients/${patientId}/stock/transactions/`
        ),
      ]);

      setMedicines(getList(medicineResponse.data));
      setDoses(getList(doseResponse.data));
      setAdherence(adherenceResponse.data);

      setRefillPredictions(getList(predictionResponse.data));
      setStockTransactions(getList(transactionResponse.data));
    } catch (err) {
      console.error("Patient details error:", err);

      const statusCode = err.response?.status;

      if (statusCode === 403) {
        setError(
          "You do not have active permission to view this patient's information."
        );
      } else if (statusCode === 404) {
        setError("The requested patient information was not found.");
      } else {
        setError(
          err.response?.data?.detail ||
            "Unable to load patient details. Please try again."
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadPatientDetails();
  }, [patientId]);

  if (loading) {
    return (
      <section className="dashboard-content">
        <div className="patient-details-loading">
          <RefreshCw className="loading-icon" size={22} />
          <p>Loading patient details...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard-content patient-details-page">

      {/* MODULE HEADER */}
      <ModuleHeader
        badge="CAREGIVER WORKSPACE"
        title="Patient Details"
        description="View authorised medication information, monitor adherence, track medicine inventory, and review refill predictions for your connected patient."
        icon={Users}
        actions={
          <>
            <Link
              to="/app/patients"
              className="refresh-button caregiver-refresh-button"
            >
              <ArrowLeft size={16} />
              Back to My Patients
            </Link>

            <button
              type="button"
              className="refresh-button caregiver-refresh-button"
              onClick={() => loadPatientDetails(true)}
              disabled={refreshing}
            >
              <RefreshCw
                size={16}
                className={refreshing ? "loading-icon" : ""}
              />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </>
        }
      />

      {error && (
        <div className="patient-details-message" role="alert">
          <p>{error}</p>
        </div>
      )}

      {patient && (
        <>
          {/* PATIENT PROFILE */}
          <div className="dashboard-panel patient-information-panel">
            <div className="patient-profile-icon">
              <UserRound size={27} />
            </div>

            <div className="patient-profile-information">
              <h2>{patient.patient_name || "Patient"}</h2>
              <p>{patient.patient_email || "Email not available"}</p>
              <span>
                Caregiver relationship:{" "}
                {patient.relationship || "Not specified"}
              </span>
            </div>

            <StatusBadge status={patient.status} />
          </div>

          {patient.status === "active" && (
            <>
              {/* PATIENT SUMMARY */}
              <div className="patient-summary-grid">
                <div className="dashboard-panel patient-summary-card">
                  <div className="patient-summary-icon">
                    <Pill size={20} />
                  </div>
                  <span>Active Medicines</span>
                  <strong>{medicines.length}</strong>
                </div>

                <div className="dashboard-panel patient-summary-card">
                  <div className="patient-summary-icon">
                    <Clock size={20} />
                  </div>
                  <span>Today's Doses</span>
                  <strong>{doses.length}</strong>
                </div>

                <div className="dashboard-panel patient-summary-card">
                  <div className="patient-summary-icon">
                    <Activity size={20} />
                  </div>
                  <span>Adherence</span>
                  <strong>
                    {adherence?.adherence_percent ?? 0}%
                  </strong>
                </div>
              </div>

              {/* ADHERENCE OVERVIEW */}
              <div className="dashboard-panel patient-adherence-panel">
                <div className="patient-section-heading">
                  <div>
                    <h2>Adherence Overview</h2>
                    <p>Recorded doses up to the present time</p>
                  </div>
                </div>

                <div className="patient-adherence-progress">
                  <div className="patient-progress-track">
                    <div
                      className="patient-progress-fill"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            Number(adherence?.adherence_percent) || 0
                          )
                        )}%`,
                      }}
                    />
                  </div>

                  <strong>
                    {adherence?.adherence_percent ?? 0}%
                  </strong>
                </div>

                <div className="patient-adherence-stats">
                  <div>
                    <span className="adherence-dot taken-dot" />
                    Taken: <strong>{adherence?.taken ?? 0}</strong>
                  </div>
                  <div>
                    <span className="adherence-dot skipped-dot" />
                    Skipped: <strong>{adherence?.skipped ?? 0}</strong>
                  </div>
                  <div>
                    <span className="adherence-dot pending-dot" />
                    Pending: <strong>{adherence?.pending ?? 0}</strong>
                  </div>
                </div>
              </div>

              {/* TODAY'S MEDICATION SCHEDULE */}
              <div className="dashboard-panel patient-data-panel">
                <div className="patient-section-heading">
                  <div>
                    <h2>Today's Medication Schedule</h2>
                    <p>Today's scheduled doses and their current status</p>
                  </div>
                </div>

                {doses.length === 0 ? (
                  <div className="patient-empty-state">
                    <Clock size={24} />
                    <p>No doses scheduled for today.</p>
                  </div>
                ) : (
                  <div className="patient-table-wrapper">
                    <table className="patient-details-table">
                      <thead>
                        <tr>
                          <th>Medicine</th>
                          <th>Strength</th>
                          <th>Scheduled Time</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {doses.map((dose) => (
                          <tr key={dose.id}>
                            <td>{dose.medicine_name || "Medicine"}</td>
                            <td>{dose.medicine_strength || "—"}</td>
                            <td>{formatTime(dose.due_at)}</td>
                            <td>
                              <StatusBadge status={dose.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* PATIENT MEDICINES */}
              <div className="dashboard-panel patient-data-panel">
                <div className="patient-section-heading">
                  <div>
                    <h2>Patient Medicines</h2>
                    <p>Medicines currently active in the patient's account</p>
                  </div>
                </div>

                {medicines.length === 0 ? (
                  <div className="patient-empty-state">
                    <Pill size={24} />
                    <p>No active medicines have been added.</p>
                  </div>
                ) : (
                  <div className="patient-medicine-list">
                    {medicines.map((medicine) => (
                      <div
                        className="patient-medicine-item"
                        key={medicine.id}
                      >
                        <div className="patient-medicine-icon">
                          <Pill size={20} />
                        </div>

                        <div className="patient-medicine-info">
                          <h3>{medicine.name}</h3>
                          <p>
                            {medicine.strength || "Strength not specified"}
                            {medicine.form ? ` · ${medicine.form}` : ""}
                          </p>

                          {medicine.instructions && (
                            <span>{medicine.instructions}</span>
                          )}
                        </div>

                        <div className="patient-medicine-stock">
                          <Package size={16} />
                          <span>
                            Stock: {medicine.stock_quantity ?? 0}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* PATIENT STOCK MONITORING */}
              <div className="dashboard-panel patient-data-panel">
                <div className="patient-section-heading">
                  <div>
                    <h2>
                      <Package size={20} />
                      Patient Stock Monitoring
                    </h2>
                    <p>
                      Read-only overview of the patient's medicine inventory
                    </p>
                  </div>
                </div>

                {medicines.length === 0 ? (
                  <div className="patient-empty-state">
                    <Package size={24} />
                    <p>No medicine stock information is available.</p>
                  </div>
                ) : (
                  <div className="patient-medicine-list">
                    {medicines.map((medicine) => {
                      const prediction = refillPredictions.find(
                        (item) =>
                          Number(item.medicine_id) === Number(medicine.id)
                      );

                      const stock = Number(
                        prediction?.remaining_stock ??
                        medicine.stock_quantity ??
                        0
                      );

                      const threshold = Number(
                        prediction?.low_stock_threshold ??
                        medicine.low_stock_threshold ??
                        0
                      );

                      const isLowStock =
                        prediction?.low_stock ??
                        (threshold > 0 && stock <= threshold);

                      return (
                        <div
                          className="patient-medicine-item"
                          key={medicine.id}
                        >
                          <div className="patient-medicine-icon">
                            {isLowStock ? (
                              <AlertTriangle size={20} />
                            ) : (
                              <Package size={20} />
                            )}
                          </div>

                          <div className="patient-medicine-info">
                            <h3>{medicine.name}</h3>
                            <p>
                              {medicine.strength || "Strength not specified"}
                              {medicine.form ? ` · ${medicine.form}` : ""}
                            </p>

                            <span>
                              Low-stock threshold: {threshold} units
                            </span>
                          </div>

                          <div className="patient-medicine-stock">
                            <strong>{stock}</strong>
                            <span>Units remaining</span>
                            <StockStatus
                              prediction={{
                                ...prediction,
                                remaining_stock: stock,
                                low_stock: isLowStock,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* REFILL PREDICTIONS */}
              <div className="dashboard-panel patient-data-panel">
                <div className="patient-section-heading">
                  <div>
                    <h2>
                      <TrendingDown size={20} />
                      Refill Predictions
                    </h2>
                    <p>
                      Estimated stock depletion and recommended refill dates
                    </p>
                  </div>
                </div>

                {refillPredictions.length === 0 ? (
                  <div className="patient-empty-state">
                    <CalendarDays size={24} />
                    <p>No refill predictions are currently available.</p>
                  </div>
                ) : (
                  <div className="patient-table-wrapper">
                    <table className="patient-details-table">
                      <thead>
                        <tr>
                          <th>Medicine</th>
                          <th>Remaining Stock</th>
                          <th>Daily Consumption</th>
                          <th>Days Remaining</th>
                          <th>Estimated Depletion</th>
                          <th>Recommended Refill</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {refillPredictions.map((prediction) => (
                          <tr key={prediction.medicine_id}>
                            <td>
                              <strong>
                                {prediction.medicine_name || "Medicine"}
                              </strong>
                              <br />
                              <small>
                                {prediction.strength || ""}
                              </small>
                            </td>

                            <td>
                              {prediction.remaining_stock ?? "—"}
                            </td>

                            <td>
                              {prediction.average_daily_consumption ??
                                prediction.actual_daily_consumption ??
                                prediction.prescribed_daily_consumption ??
                                "—"}
                            </td>

                            <td>
                              {prediction.prediction_available
                                ? `${prediction.days_remaining} days`
                                : "Unavailable"}
                            </td>

                            <td>
                              {formatDate(
                                prediction.estimated_depletion_date
                              )}
                            </td>

                            <td>
                              {formatDate(
                                prediction.recommended_refill_date
                              )}
                            </td>

                            <td>
                              {prediction.low_stock ? (
                                <StatusBadge status="low" />
                              ) : prediction.prediction_available ? (
                                <StatusBadge status="active" />
                              ) : (
                                <StatusBadge status="pending" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* STOCK TRANSACTION HISTORY */}
              <div className="dashboard-panel patient-data-panel">
                <div className="patient-section-heading">
                  <div>
                    <h2>
                      <History size={20} />
                      Stock Transaction History
                    </h2>
                    <p>
                      Historical record of medicine stock changes
                    </p>
                  </div>
                </div>

                {stockTransactions.length === 0 ? (
                  <div className="patient-empty-state">
                    <History size={24} />
                    <p>No stock transactions have been recorded.</p>
                  </div>
                ) : (
                  <div className="patient-table-wrapper">
                    <table className="patient-details-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Medicine</th>
                          <th>Transaction</th>
                          <th>Quantity</th>
                          <th>Stock Before</th>
                          <th>Stock After</th>
                          <th>Notes</th>
                        </tr>
                      </thead>

                      <tbody>
                        {stockTransactions.map((transaction) => (
                          <tr key={transaction.id}>
                            <td>
                              {formatDate(transaction.created_at)}
                              <br />
                              <small>
                                {formatTime(transaction.created_at)}
                              </small>
                            </td>

                            <td>
                              {transaction.medicine_name || "Medicine"}
                            </td>

                            <td>
                              <StatusBadge
                                status={transaction.transaction_type}
                              />
                            </td>

                            <td>{transaction.quantity ?? "—"}</td>
                            <td>{transaction.stock_before ?? "—"}</td>
                            <td>{transaction.stock_after ?? "—"}</td>
                            <td>{transaction.notes || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
