import { useEffect, useState } from "react";
import api from "../api";
import { loadAccessiblePatients } from "../api/patients";
import { useAuth } from "../auth/AuthContext";

export default function HistoryPage() {
  const { user } = useAuth();
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    loadAccessiblePatients(user)
      .then((options) => {
        if (active) {
          setPatients(options);
          if (options.length) {
            setPatientId(String(options[0].id));
          } else {
            setLoading(false);
          }
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.detail || "Patient list could not load.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (user.role !== "patient" && !patientId) return undefined;
    let active = true;
    const params =
      user.role === "patient" ? {} : { patient_id: Number(patientId) };
    setLoading(true);
    setError("");
    Promise.all([
      api.get("/medication-logs", { params }),
      api.get("/reminders", { params }),
      api.get("/medicines", { params }),
    ])
      .then(([{ data: logs }, { data: reminders }, { data: medicines }]) => {
        if (!active) return;
        const medicineById = new Map(
          medicines.map((medicine) => [medicine.id, medicine]),
        );
        const loggedReminderIds = new Set(
          logs.map((log) => log.reminder_id).filter((id) => id !== null),
        );
        const logEntries = logs.map((log) => ({
          id: `log-${log.id}`,
          medicine: medicineById.get(log.medicine_id),
          scheduled_for: log.scheduled_for,
          dose_quantity: log.dose_quantity,
          status: log.status,
        }));
        const reminderEntries = reminders
          .filter(
            (reminder) =>
              ["taken", "missed", "snoozed"].includes(reminder.status) &&
              (reminder.status === "snoozed" ||
                !loggedReminderIds.has(reminder.id)),
          )
          .map((reminder) => ({
            id: `reminder-${reminder.id}`,
            medicine: medicineById.get(reminder.medicine_id),
            scheduled_for: reminder.scheduled_for,
            snoozed_until: reminder.snoozed_until,
            dose_quantity: reminder.dose_quantity,
            status: reminder.status,
          }));
        setEntries(
          [...logEntries, ...reminderEntries].sort(
            (left, right) =>
              new Date(right.scheduled_for) - new Date(left.scheduled_for),
          ),
        );
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail ||
              "Medication history could not load.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [patientId, user.role]);

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">MEDICATION RECORD</p>
          <h1>Medication history</h1>
          <p className="intro">
            Recorded doses and reminder states from your PillSync account.
          </p>
        </div>
        {user.role !== "patient" && (
          <label className="filter-label">
            Patient
            <select
              value={patientId}
              onChange={(event) => setPatientId(event.target.value)}
              disabled={!patients.length}
            >
              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.full_name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && <p className="error-message">{error}</p>}
      <section className="panel">
        {loading ? (
          <p className="loading-message">Loading medication history…</p>
        ) : entries.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Dosage</th>
                  <th>Scheduled date and time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.medicine?.name || "Medicine no longer listed"}</td>
                    <td>
                      {entry.medicine?.dosage || "Dosage not available"}
                      {entry.dose_quantity > 0 && (
                        <small>
                          {entry.dose_quantity}{" "}
                          {entry.medicine?.stock_unit || "units"} recorded
                        </small>
                      )}
                    </td>
                    <td>
                      {new Date(entry.scheduled_for).toLocaleString()}
                      {entry.snoozed_until && (
                        <small>
                          Snoozed until{" "}
                          {new Date(entry.snoozed_until).toLocaleString()}
                        </small>
                      )}
                    </td>
                    <td>
                      <span className={`status-pill status-${entry.status}`}>
                        {entry.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-state">No medication records are available yet.</p>
        )}
      </section>
    </section>
  );
}
