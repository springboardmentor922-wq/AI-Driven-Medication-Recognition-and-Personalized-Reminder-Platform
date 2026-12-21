import { useTranslation } from "react-i18next";
import ModuleHeader from "../components/ModuleHeader";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Package,
  RefreshCw,
  UserRound,
} from "lucide-react";
import api from "../api/client";

const extractList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.patients)) return data.patients;
  if (Array.isArray(data?.doses)) return data.doses;
  if (Array.isArray(data?.medicines)) return data.medicines;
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
    user.username ||
    user.email ||
    "Patient"
  );
};

const getMedicineName = (item) =>
  item.medicine_name ||
  item.schedule?.medicine?.name ||
  item.medicine?.name ||
  item.name ||
  "Medicine";

const getStock = (medicine) => {
  const value = medicine.stock_quantity;
  return value === null || value === undefined ? null : Number(value);
};

const getDoseStatus = (dose) => {
  const status = String(dose.status || "pending").toLowerCase();
  return ["taken", "skipped", "pending"].includes(status)
    ? status
    : "pending";
};

const getDueTime = (dose) => {
  const value = dose.due_at || dose.scheduled_at || dose.time;

  if (!value) return "Time not available";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
};

export default function Alerts() {
  const { t } = useTranslation();
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const patientsResponse = await api.get("/caregiver/patients/");
      const patients = extractList(patientsResponse.data);

      const patientResults = await Promise.allSettled(
        patients.map(async (patient) => {
          const patientId = getPatientId(patient);

          if (!patientId) {
            throw new Error("Patient profile ID is missing.");
          }

          const [dosesResult, medicinesResult] = await Promise.allSettled([
            api.get(`/caregiver/patients/${patientId}/doses/today/`),
            api.get(`/caregiver/patients/${patientId}/medicines/`),
          ]);

          if (dosesResult.status === "rejected" &&
              medicinesResult.status === "rejected") {
            throw new Error("Unable to retrieve this patient's medication data.");
          }

          const doses =
            dosesResult.status === "fulfilled"
              ? extractList(dosesResult.value.data)
              : [];

          const medicines =
            medicinesResult.status === "fulfilled"
              ? extractList(medicinesResult.value.data)
              : [];

          return {
            patient,
            patientId,
            doses,
            medicines,
            dataWarning:
              dosesResult.status === "rejected" ||
              medicinesResult.status === "rejected",
          };
        })
      );

      const generatedAlerts = [];

      patientResults.forEach((result) => {
        if (result.status !== "fulfilled") return;

        const {
          patient,
          patientId,
          doses,
          medicines,
          dataWarning,
        } = result.value;

        const patientName = getPatientName(patient);

        if (dataWarning) {
          generatedAlerts.push({
            id: `data-${patientId}`,
            patientId,
            patientName,
            type: "data",
            severity: "medium",
            title: "Incomplete medication data",
            message: "Some medication information could not be retrieved.",
            time: "Requires review",
          });
        }

        doses.forEach((dose) => {
          const status = getDoseStatus(dose);

          if (status === "skipped") {
            generatedAlerts.push({
              id: `skipped-${patientId}-${dose.id ?? getMedicineName(dose)}-${dose.due_at ?? ""}`,
              patientId,
              patientName,
              type: "skipped",
              severity: "high",
              title: "Medication marked as skipped",
              message: `${getMedicineName(dose)} was marked as skipped.`,
              time: getDueTime(dose),
            });
          } else if (status === "pending") {
            generatedAlerts.push({
              id: `pending-${patientId}-${dose.id ?? getMedicineName(dose)}-${dose.due_at ?? ""}`,
              patientId,
              patientName,
              type: "pending",
              severity: "medium",
              title: "Medication dose pending",
              message: `${getMedicineName(dose)} is awaiting an update.`,
              time: getDueTime(dose),
            });
          }
        });

        medicines.forEach((medicine) => {
          const stock = getStock(medicine);

          if (stock !== null && Number.isFinite(stock) && stock <= 5) {
            generatedAlerts.push({
              id: `stock-${patientId}-${medicine.id ?? medicine.name}`,
              patientId,
              patientName,
              type: "stock",
              severity: stock <= 2 ? "high" : "medium",
              title: stock === 0 ? "Medicine out of stock" : "Low medicine stock",
              message: `${getMedicineName(medicine)} has ${stock} units remaining.`,
              time: "Stock status",
            });
          }
        });
      });

      setAlerts(generatedAlerts);
      setLastUpdated(new Date());
    } catch (err) {
      console.error("Caregiver alerts error:", err);
      setError(
        err.response?.data?.detail ||
          "Unable to load alerts. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const filteredAlerts = useMemo(() => {
    if (filter === "all") return alerts;
    return alerts.filter((alert) => alert.type === filter);
  }, [alerts, filter]);

  const counts = useMemo(
    () => ({
      all: alerts.length,
      skipped: alerts.filter((a) => a.type === "skipped").length,
      pending: alerts.filter((a) => a.type === "pending").length,
      stock: alerts.filter((a) => a.type === "stock").length,
    }),
    [alerts]
  );

  const getIcon = (type) => {
    if (type === "skipped") return <AlertTriangle size={19} />;
    if (type === "pending") return <Clock size={19} />;
    if (type === "stock") return <Package size={19} />;
    if (type === "data") return <AlertTriangle size={19} />;
    return <Bell size={19} />;
  };

  return (
    <div className="dashboard-content caregiver-alerts">
      
<ModuleHeader
  badge="CAREGIVER WORKSPACE"
  title="Patient Alerts"
  
  description="Monitor medication activity, skipped doses, pending reminders, and medicine stock warnings for your assigned patients."
  
  icon={Bell}
  actions={
    <button
      type="button"
      className="refresh-button caregiver-refresh-button"
      onClick={loadAlerts}
      disabled={loading}
    >
      <RefreshCw
        size={16}
        className={loading ? "caregiver-spin" : ""}
      />
      {loading ? t("Refreshing") : t("Refresh")}
    </button>
  }
/>


{lastUpdated && (
  <span className="reports-generated">
    Last updated: {lastUpdated.toLocaleTimeString()}
  </span>
)}

      {error && (
        <div className="caregiver-alert-error">
          {error}
          <button onClick={loadAlerts}>Retry</button>
        </div>
      )}

      <div className="caregiver-alert-summary">
        <div className="dashboard-panel">
          <span>Total alerts</span>
          <strong>{counts.all}</strong>
        </div>
        <div className="dashboard-panel">
          <span>Skipped doses</span>
          <strong>{counts.skipped}</strong>
        </div>
        <div className="dashboard-panel">
          <span>Pending doses</span>
          <strong>{counts.pending}</strong>
        </div>
        <div className="dashboard-panel">
          <span>Low stock</span>
          <strong>{counts.stock}</strong>
        </div>
      </div>

      <section className="dashboard-panel caregiver-alert-list-panel">
        <div className="caregiver-alert-list-heading">
          <div>
            <h2>Alert Center</h2>
            <p>Medication alerts generated from current patient records.</p>
          </div>

          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            aria-label="Filter alerts"
          >
            <option value="all">All alerts</option>
            <option value="skipped">Skipped doses</option>
            <option value="pending">Pending doses</option>
            <option value="stock">Low stock</option>
            <option value="data">Data warnings</option>
          </select>
        </div>

        {loading ? (
          <div className="caregiver-alert-empty">
            <RefreshCw size={25} />
            <p>Checking patient medication activity...</p>
          </div>
        ) : filteredAlerts.length === 0 ? (
          <div className="caregiver-alert-empty">
            <CheckCircle2 size={34} />
            <h3>No alerts found</h3>
            <p>
              There are no alerts matching this filter in the latest data.
            </p>
          </div>
        ) : (
          <div className="caregiver-alert-items">
            {filteredAlerts.map((alert) => (
              <article
                className={`caregiver-alert-item ${alert.severity}`}
                key={alert.id}
              >
                <div className={`caregiver-alert-icon ${alert.type}`}>
                  {getIcon(alert.type)}
                </div>

                <div className="caregiver-alert-details">
                  <div className="caregiver-alert-title-row">
                    <h3>{alert.title}</h3>
                    <span className={`caregiver-alert-severity ${alert.severity}`}>
                      {alert.severity === "high" ? "High priority" : "Review"}
                    </span>
                  </div>

                  <p>{alert.message}</p>

                  <div className="caregiver-alert-meta">
                    <span>
                      <UserRound size={14} />
                      {alert.patientName}
                    </span>
                    <span>{alert.time}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="caregiver-alert-disclaimer">
        <Bell size={18} />
        <p>
          These alerts are generated when this page retrieves patient records.
          They are not push notifications and do not automatically contact
          patients or caregivers.
        </p>
      </div>
    </div>
  );
}
