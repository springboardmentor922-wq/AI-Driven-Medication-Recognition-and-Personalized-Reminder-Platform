
import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Pill,
  RefreshCw,
  CheckCircle2,
  CircleAlert,
  Hourglass,
} from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";
import { getDoses } from "../services/medicationService";

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatDate = (dateString, options = {}) => {
  if (!dateString) return "—";

  const date = new Date(`${dateString}T12:00:00`);

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...options,
  });
};

const formatDateTime = (dateString) => {
  if (!dateString) return "—";

  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getStatus = (dose) => {
  const normalized = (dose?.status || "pending").toLowerCase();

  if (normalized === "taken") return "taken";
  if (normalized === "missed") return "missed";
  if (normalized === "cancelled") return "cancelled";

  if (
    normalized === "snoozed" ||
    (normalized === "pending" && dose?.snoozed_until)
  ) {
    return "snoozed";
  }

  return "pending";
};

const periodOptions = [
  { label: "Daily", value: "daily" },
  { label: "Weekly", value: "weekly" },
  { label: "Monthly", value: "monthly" },
];

function MedicationHistory() {
  const [selectedDate, setSelectedDate] = useState(getLocalDate());
  const [period, setPeriod] = useState("monthly");
  const [doses, setDoses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchHistory = useCallback(async (showRefresh = false) => {
    try {
      setError("");

      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const response = await getDoses(selectedDate, period);

      setDoses(Array.isArray(response) ? response : []);
    } catch (err) {
      console.error("Medication history error:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load medication history. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDate, period]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const changeDate = (direction) => {
    const date = new Date(`${selectedDate}T12:00:00`);

    if (period === "daily") {
      date.setDate(date.getDate() + direction);
    } else if (period === "weekly") {
      date.setDate(date.getDate() + direction * 7);
    } else {
      date.setMonth(date.getMonth() + direction);
    }

    setSelectedDate(getLocalDate(date));
  };

  const getPeriodLabel = () => {
  const date = new Date(`${selectedDate}T12:00:00`);

  if (period === "daily") {
    return date.toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  if (period === "weekly") {
    const start = new Date(date);

    // Convert Sunday-based day numbering to Monday-based.
    const daysSinceMonday = (date.getDay() + 6) % 7;

    start.setDate(date.getDate() - daysSinceMonday);

    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    return `${formatDate(getLocalDate(start))} – ${formatDate(getLocalDate(end))}`;
  }

  return date.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
};

  const stats = {
    total: doses.length,
    taken: doses.filter((dose) => getStatus(dose) === "taken").length,
    missed: doses.filter((dose) => getStatus(dose) === "missed").length,
    pending: doses.filter((dose) => getStatus(dose) === "pending").length,
    snoozed: doses.filter((dose) => getStatus(dose) === "snoozed").length,
    cancelled: doses.filter((dose) => getStatus(dose) === "cancelled").length,
  };

  const sortedDoses = [...doses].sort(
    (a, b) =>
      new Date(b.scheduled_datetime) - new Date(a.scheduled_datetime)
  );

  return (
    <DashboardLayout>
      <div className="history-page">
        <div className="history-heading">
          <div>
            <span className="history-eyebrow">MEDICATION TRACKING</span>
            <h1>Medication History</h1>
            <p>
              Review your scheduled doses and track your medication activity.
            </p>
          </div>

          <button
            type="button"
            className="history-refresh-button"
            onClick={() => fetchHistory(true)}
            disabled={loading || refreshing}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "history-spinning" : ""}
            />
            Refresh
          </button>
        </div>

        <section className="history-filter-card">
          <div className="history-filter-top">
            <div className="history-filter-title">
              <CalendarDays size={20} />
              <div>
                <h2>History period</h2>
                <p>Select the period you want to review.</p>
              </div>
            </div>

            <div className="history-period-options">
              {periodOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`history-period-button ${
                    period === option.value ? "active" : ""
                  }`}
                  onClick={() => setPeriod(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="history-date-navigation">
            <button
              type="button"
              className="history-nav-button"
              onClick={() => changeDate(-1)}
              aria-label="Previous period"
            >
              <ChevronLeft size={19} />
            </button>

            <div className="history-selected-period">
              <strong>{getPeriodLabel()}</strong>
              <span>
                {period === "daily"
                  ? "Selected day"
                  : period === "weekly"
                    ? "Monday to Sunday"
                    : "Complete calendar month"}
              </span>
            </div>

            <button
              type="button"
              className="history-nav-button"
              onClick={() => changeDate(1)}
              aria-label="Next period"
            >
              <ChevronRight size={19} />
            </button>

            <input
              type="date"
              className="history-date-input"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              aria-label="Choose history date"
            />

            <button
              type="button"
              className="history-today-button"
              onClick={() => setSelectedDate(getLocalDate())}
            >
              Today
            </button>
          </div>
        </section>

        <section className="history-stat-grid">
          <div className="history-stat-card">
            <div className="history-stat-icon blue">
              <ClipboardList size={20} />
            </div>
            <div>
              <span>Total doses</span>
              <strong>{stats.total}</strong>
            </div>
          </div>

          <div className="history-stat-card">
            <div className="history-stat-icon green">
              <CheckCircle2 size={20} />
            </div>
            <div>
              <span>Taken</span>
              <strong>{stats.taken}</strong>
            </div>
          </div>

          <div className="history-stat-card">
            <div className="history-stat-icon orange">
              <Hourglass size={20} />
            </div>
            <div>
              <span>Pending</span>
              <strong>{stats.pending}</strong>
            </div>
          </div>

          <div className="history-stat-card">
            <div className="history-stat-icon red">
              <CircleAlert size={20} />
            </div>
            <div>
              <span>Missed</span>
              <strong>{stats.missed}</strong>
            </div>
          </div>

          <div className="history-stat-card">
            <div className="history-stat-icon gray">
              <CircleAlert size={20} />
            </div>
            <div>
              <span>Cancelled</span>
              <strong>{stats.cancelled}</strong>
            </div>
          </div>
        </section>

        <section className="history-records-section">
          <div className="history-records-heading">
            <div>
              <h2>Dose records</h2>
              <p>
                {stats.total} record{stats.total === 1 ? "" : "s"} found for
                this period
              </p>
            </div>
          </div>

          {loading ? (
            <div className="history-state-card">
              <RefreshCw size={25} className="history-spinning" />
              <p>Loading medication history...</p>
            </div>
          ) : error ? (
            <div className="history-state-card history-error">
              <CircleAlert size={26} />
              <p>{error}</p>
              <button type="button" onClick={() => fetchHistory()}>
                Try again
              </button>
            </div>
          ) : sortedDoses.length === 0 ? (
            <div className="history-state-card">
              <div className="history-empty-icon">
                <ClipboardList size={30} />
              </div>
              <h3>No dose records found</h3>
              <p>
                There are no scheduled medication doses recorded for this
                period.
              </p>
            </div>
          ) : (
            <div className="history-record-list">
              {sortedDoses.map((dose) => {
                const status = getStatus(dose);

                return (
                  <article className="history-record-card" key={dose.id}>
                    <div className="history-record-icon">
                      <Pill size={22} />
                    </div>

                    <div className="history-record-main">
                      <div className="history-record-title-row">
                        <h3>{dose.medicine_name || "Medication"}</h3>
                        <span className={`history-status ${status}`}>
                          {status}
                        </span>
                      </div>

                      <p className="history-record-details">
                        {dose.dosage || "Dosage not available"}
                        {dose.frequency ? ` · ${dose.frequency}` : ""}
                      </p>

                      <div className="history-record-meta">
                        <span>
                          <CalendarDays size={14} />
                          Scheduled: {formatDateTime(dose.scheduled_datetime)}
                        </span>

                        {dose.taken_at && (
                          <span>
                            <CheckCircle2 size={14} />
                            Taken: {formatDateTime(dose.taken_at)}
                          </span>
                        )}

                        {status === "snoozed" && dose.snoozed_until && (
                          <span>
                            <Clock3 size={14} />
                            Snoozed until: {formatDateTime(dose.snoozed_until)}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {stats.snoozed > 0 && (
          <p className="history-snoozed-note">
            {stats.snoozed} snoozed record{stats.snoozed === 1 ? "" : "s"}{" "}
            included in this period.
          </p>
        )}
      </div>
    </DashboardLayout>
  );
}

export default MedicationHistory;
