
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Pill,
  RefreshCw,
  XCircle,
} from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";
import {
  getDoses,
  updateDoseAction,
} from "../services/medicationService";

const getLocalDate = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatDisplayDate = (dateString) => {
  if (!dateString) return "";

  return new Date(`${dateString}T00:00:00`).toLocaleDateString(
    undefined,
    {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }
  );
};

const formatDoseTime = (dateTime) => {
  if (!dateTime) return "Time unavailable";

  return new Date(dateTime).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getStatusClass = (status) => {
  switch (status?.toUpperCase()) {
    case "TAKEN":
      return "taken";
    case "MISSED":
      return "missed";
    default:
      return "pending";
  }
};

function MedicationSchedule() {
  const [selectedDate, setSelectedDate] = useState(getLocalDate());
  const [doses, setDoses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(null);
  const [actionMessage, setActionMessage] = useState("");

  const loadDoses = useCallback(async () => {
    setLoading(true);
    setError("");
    setActionMessage("");

    try {
      const response = await getDoses(selectedDate);

      const sortedDoses = [...response].sort(
        (a, b) =>
          new Date(a.scheduled_datetime) -
          new Date(b.scheduled_datetime)
      );

      setDoses(sortedDoses);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load your medication schedule. Please try again."
      );
      setDoses([]);
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadDoses();
  }, [loadDoses]);

  const changeDate = (days) => {
    const date = new Date(`${selectedDate}T00:00:00`);
    date.setDate(date.getDate() + days);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    setSelectedDate(`${year}-${month}-${day}`);
  };

  const handleDoseAction = async (dose, action) => {
    setActionLoading(dose.id);
    setActionMessage("");
    setError("");

    try {
      if (action === "snooze") {
        await updateDoseAction(dose.id, "snooze", 10);
        setActionMessage("Dose reminder snoozed for 10 minutes.");
      } else {
        await updateDoseAction(dose.id, action);

        setActionMessage(
          action === "taken"
            ? "Dose marked as taken."
            : "Dose marked as missed."
        );
      }

      await loadDoses();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to update this dose. Please try again."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const totalCount = doses.length;
  const takenCount = doses.filter(
    (dose) => dose.status?.toUpperCase() === "TAKEN"
  ).length;
  const missedCount = doses.filter(
    (dose) => dose.status?.toUpperCase() === "MISSED"
  ).length;
  const pendingCount = doses.filter(
    (dose) => dose.status?.toUpperCase() === "PENDING"
  ).length;

  const isDoseDue = (dose) =>
    new Date() >= new Date(dose.scheduled_datetime);

  return (
    <DashboardLayout
      title="Medication Schedule"
      subtitle="View and manage your scheduled medication doses"
    >
      <div className="schedule-page">
        <div className="schedule-date-card">
          <div className="schedule-date-information">
            <div className="schedule-date-icon">
              <CalendarDays size={22} />
            </div>

            <div>
              <span className="schedule-eyebrow">
                SELECTED DATE
              </span>
              <h2>{formatDisplayDate(selectedDate)}</h2>
            </div>
          </div>

          <div className="schedule-date-controls">
            <button
              type="button"
              className="schedule-date-button"
              onClick={() => changeDate(-1)}
              aria-label="Previous day"
            >
              <ChevronLeft size={18} />
            </button>

            <input
              type="date"
              value={selectedDate}
              onChange={(event) =>
                setSelectedDate(event.target.value)
              }
              aria-label="Select schedule date"
            />

            <button
              type="button"
              className="schedule-date-button"
              onClick={() => changeDate(1)}
              aria-label="Next day"
            >
              <ChevronRight size={18} />
            </button>

            <button
              type="button"
              className="schedule-today-button"
              onClick={() => setSelectedDate(getLocalDate())}
            >
              Today
            </button>
          </div>
        </div>

        <div className="schedule-stat-grid">
          <div className="schedule-stat-card">
            <div className="schedule-stat-icon blue">
              <Pill size={20} />
            </div>
            <div>
              <span>Total Doses</span>
              <strong>{loading ? "—" : totalCount}</strong>
            </div>
          </div>

          <div className="schedule-stat-card">
            <div className="schedule-stat-icon green">
              <CheckCircle2 size={20} />
            </div>
            <div>
              <span>Taken</span>
              <strong>{loading ? "—" : takenCount}</strong>
            </div>
          </div>

          <div className="schedule-stat-card">
            <div className="schedule-stat-icon orange">
              <Clock3 size={20} />
            </div>
            <div>
              <span>Pending</span>
              <strong>{loading ? "—" : pendingCount}</strong>
            </div>
          </div>

          <div className="schedule-stat-card">
            <div className="schedule-stat-icon red">
              <XCircle size={20} />
            </div>
            <div>
              <span>Missed</span>
              <strong>{loading ? "—" : missedCount}</strong>
            </div>
          </div>
        </div>

        <div className="schedule-list-heading">
          <div>
            <h2>Scheduled Doses</h2>
            <p>
              Review each dose and update its status when appropriate.
            </p>
          </div>

          <button
            type="button"
            className="schedule-refresh-button"
            onClick={loadDoses}
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? "refresh-spinning" : ""}
            />
            Refresh
          </button>
        </div>

        {actionMessage && (
          <div className="schedule-success-message" role="status">
            <CheckCircle2 size={17} />
            {actionMessage}
          </div>
        )}

        {error && (
          <div className="patient-dashboard-error" role="alert">
            <AlertCircle size={19} />
            <span>{error}</span>
            <button type="button" onClick={loadDoses}>
              Try Again
            </button>
          </div>
        )}

        {loading ? (
          <div className="content-card patient-schedule-empty">
            Loading your medication schedule...
          </div>
        ) : !error && doses.length === 0 ? (
          <div className="content-card patient-schedule-empty">
            <CalendarDays size={34} />

            <h3>No doses scheduled for this date</h3>

            <p>
              Scheduled medication doses will appear here when
              they are available.
            </p>
          </div>
        ) : !error ? (
          <div className="patient-dose-list">
            {doses.map((dose) => {
              const status = dose.status?.toUpperCase();
              const statusClass = getStatusClass(dose.status);
              const isPending = status === "PENDING";
              const isBusy = actionLoading === dose.id;

              return (
                <div className="schedule-dose-card" key={dose.id}>
                  <div className="patient-dose-icon">
                    <Pill size={21} />
                  </div>

                  <div className="patient-dose-details">
                    <strong>
                      {dose.medicine_name ||
                        `Medication #${dose.medication_id}`}
                    </strong>

                    <span>
                      {dose.dosage || "Dosage unavailable"}
                      {dose.frequency ? ` • ${dose.frequency}` : ""}
                    </span>

                    <small>
                      Scheduled at {formatDoseTime(dose.scheduled_datetime)}
                    </small>

                    {dose.snoozed_until && isPending && (
                      <small className="schedule-snooze-information">
                        Snoozed until {formatDoseTime(dose.snoozed_until)}
                      </small>
                    )}
                  </div>

                  <div className="schedule-dose-actions">
                    <span
                      className={`patient-dose-status ${statusClass}`}
                    >
                      {dose.status || "Pending"}
                    </span>

                    {isPending && (
                      <div className="schedule-action-buttons">
                        <button
                          type="button"
                          className="schedule-action-button taken"
                          disabled={Boolean(actionLoading)}
                          onClick={() =>
                            handleDoseAction(dose, "taken")
                          }
                        >
                          Taken
                        </button>

                        <button
                          type="button"
                          className="schedule-action-button missed"
                          disabled={Boolean(actionLoading)}
                          onClick={() =>
                            handleDoseAction(dose, "missed")
                          }
                        >
                          Missed
                        </button>

                        {isDoseDue(dose) && (
                          <button
                            type="button"
                            className="schedule-action-button snooze"
                            disabled={Boolean(actionLoading)}
                            onClick={() =>
                              handleDoseAction(dose, "snooze")
                            }
                          >
                            Snooze 10m
                          </button>
                        )}

                        {isBusy && (
                          <span className="schedule-action-loading">
                            Updating...
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </DashboardLayout>
  );
}

export default MedicationSchedule;
