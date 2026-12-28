
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  XCircle,
  Clock3,
  RefreshCw,
  CalendarDays,
  Pill,
  TrendingUp,
  Filter,
  Timer,
  CircleCheck,
} from "lucide-react";

import api from "../services/api";
import "./DoseTracking.css";

function getMedicineName(dose) {
  return dose.medicine_name || dose.medicine?.name || "Medicine";
}

function getScheduledDate(dose) {
  return dose.scheduled_time || dose.scheduled_at || dose.created_at;
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DoseTracking() {
  const [doses, setDoses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState("");

  const [medicineFilter, setMedicineFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  const loadDoses = useCallback(async () => {
    try {
      setError("");

      const response = await api.get("/doses/");
      const data = response.data;

      setDoses(
        Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : []
      );
    } catch (err) {
      console.error("Failed to load doses:", err);
      setError("Unable to load medication history. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDoses();
  }, [loadDoses]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadDoses();
  };

  const updateDose = async (doseId, action, payload = {}) => {
    try {
      setUpdatingId(doseId);
      setError("");

      await api.patch(`/doses/${doseId}/${action}`, payload);

      await loadDoses();
    } catch (err) {
      console.error("Dose update failed:", err);
      setError("Unable to update this dose. Please try again.");
    } finally {
      setUpdatingId(null);
    }
  };

  const medicines = useMemo(() => {
    return [...new Set(doses.map(getMedicineName))];
  }, [doses]);

  const stats = useMemo(() => {
    const taken = doses.filter((d) => d.status === "taken").length;
    const missed = doses.filter((d) => d.status === "missed").length;
    const pending = doses.filter((d) => d.status === "pending").length;
    const snoozed = doses.filter((d) => d.status === "snoozed").length;

    const completed = taken + missed;
    const adherence = completed
      ? Math.round((taken / completed) * 100)
      : 0;

    return {
      total: doses.length,
      taken,
      missed,
      pending,
      snoozed,
      adherence,
    };
  }, [doses]);

  const filteredDoses = useMemo(() => {
    return doses.filter((dose) => {
      const medicineMatch =
        medicineFilter === "all" ||
        getMedicineName(dose) === medicineFilter;

      const statusMatch =
        statusFilter === "all" || dose.status === statusFilter;

      const scheduledDate = getScheduledDate(dose);
      const dateMatch =
        !dateFilter ||
        (scheduledDate &&
          new Date(scheduledDate).toLocaleDateString("en-CA") ===
            dateFilter);

      return medicineMatch && statusMatch && dateMatch;
    });
  }, [doses, medicineFilter, statusFilter, dateFilter]);

  const getStatusClass = (status) => {
    return `dose-status dose-status-${status || "pending"}`;
  };

  const clearFilters = () => {
    setMedicineFilter("all");
    setStatusFilter("all");
    setDateFilter("");
  };

  if (loading) {
    return (
      <div className="dose-page">
        <div className="dose-loading">
          <RefreshCw size={25} className="dose-spin" />
          <p>Loading medication history...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dose-page">
      <div className="dose-container">

        {/* HEADER */}
        <header className="dose-header">
          <div>
            <div className="dose-eyebrow">
              <Activity size={15} />
              MEDICATION MANAGEMENT
            </div>

            <h1>Medication History</h1>

            <p>
              Track your medication activity and review your adherence
              progress.
            </p>
          </div>

          <button
            className="dose-refresh-button"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw
              size={17}
              className={refreshing ? "dose-spin" : ""}
            />
            Refresh
          </button>
        </header>

        {error && (
          <div className="dose-error">
            <XCircle size={18} />
            {error}
          </div>
        )}

        {/* SUMMARY CARDS */}
        <section className="dose-stats-grid">

          <div className="dose-stat-card">
            <div className="dose-stat-icon teal">
              <Pill size={21} />
            </div>
            <div>
              <span>Total Doses</span>
              <h2>{stats.total}</h2>
              <small>Recorded medication doses</small>
            </div>
          </div>

          <div className="dose-stat-card">
            <div className="dose-stat-icon green">
              <CheckCircle2 size={21} />
            </div>
            <div>
              <span>Taken</span>
              <h2>{stats.taken}</h2>
              <small>Completed doses</small>
            </div>
          </div>

          <div className="dose-stat-card">
            <div className="dose-stat-icon red">
              <XCircle size={21} />
            </div>
            <div>
              <span>Missed</span>
              <h2>{stats.missed}</h2>
              <small>Missed dose records</small>
            </div>
          </div>

          <div className="dose-stat-card">
            <div className="dose-stat-icon orange">
              <Clock3 size={21} />
            </div>
            <div>
              <span>Pending</span>
              <h2>{stats.pending}</h2>
              <small>Awaiting action</small>
            </div>
          </div>

          <div className="dose-stat-card">
            <div className="dose-stat-icon purple">
              <Timer size={21} />
            </div>
            <div>
              <span>Snoozed</span>
              <h2>{stats.snoozed}</h2>
              <small>Temporarily postponed</small>
            </div>
          </div>

        </section>

        {/* ADHERENCE SECTION */}
        <section className="dose-adherence-card">
          <div className="dose-adherence-content">
            <div className="dose-section-icon">
              <TrendingUp size={21} />
            </div>

            <div>
              <span className="dose-section-label">
                ADHERENCE OVERVIEW
              </span>
              <h2>Your medication progress</h2>
              <p>
                Percentage of completed doses recorded as taken.
              </p>
            </div>
          </div>

          <div className="dose-adherence-visual">
            <div
              className="dose-progress-circle"
              style={{
                background: `conic-gradient(#168f84 ${stats.adherence * 3.6}deg, #e8efee 0deg)`,
              }}
            >
              <div className="dose-progress-inner">
                <strong>{stats.adherence}%</strong>
                <span>Adherence</span>
              </div>
            </div>
          </div>

          <div className="dose-adherence-footer">
            <div>
              <CheckCircle2 size={16} />
              <span>{stats.taken} taken</span>
            </div>
            <div>
              <XCircle size={16} />
              <span>{stats.missed} missed</span>
            </div>
          </div>
        </section>

        {/* HISTORY SECTION */}
        <section className="dose-history-card">

          <div className="dose-history-header">
            <div>
              <h2>Medication Records</h2>
              <p>Review and manage your recorded doses.</p>
            </div>

            <div className="dose-record-count">
              {filteredDoses.length} records
            </div>
          </div>

          {/* FILTERS */}
          <div className="dose-filter-section">
            <div className="dose-filter-heading">
              <Filter size={17} />
              <span>Filter records</span>
            </div>

            <div className="dose-filters">

              <select
                value={medicineFilter}
                onChange={(e) => setMedicineFilter(e.target.value)}
              >
                <option value="all">All Medicines</option>
                {medicines.map((medicine) => (
                  <option key={medicine} value={medicine}>
                    {medicine}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="taken">Taken</option>
                <option value="missed">Missed</option>
                <option value="pending">Pending</option>
                <option value="snoozed">Snoozed</option>
              </select>

              <div className="dose-date-filter">
                <CalendarDays size={17} />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                />
              </div>

              <button
                className="dose-clear-button"
                onClick={clearFilters}
              >
                Clear filters
              </button>

            </div>
          </div>

          {/* TABLE */}
          <div className="dose-table-wrapper">
            <table className="dose-table">
              <thead>
                <tr>
                  <th>MEDICATION</th>
                  <th>DATE</th>
                  <th>TIME</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {filteredDoses.length === 0 ? (
                  <tr>
                    <td colSpan="5">
                      <div className="dose-empty">
                        <CircleCheck size={35} />
                        <h3>No records found</h3>
                        <p>
                          Try changing your filters or check back later.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredDoses.map((dose) => {
                    const scheduled = getScheduledDate(dose);
                    const busy = updatingId === dose.id;

                    return (
                      <tr key={dose.id}>
                        <td>
                          <div className="dose-medicine-cell">
                            <div className="dose-medicine-icon">
                              <Pill size={19} />
                            </div>
                            <div>
                              <strong>{getMedicineName(dose)}</strong>
                              <small>{dose.dosage || "Medication dose"}</small>
                            </div>
                          </div>
                        </td>

                        <td>{formatDate(scheduled)}</td>

                        <td>{formatTime(scheduled)}</td>

                        <td>
                          <span className={getStatusClass(dose.status)}>
                            <span className="dose-status-dot" />
                            {dose.status || "pending"}
                          </span>

                          {dose.status === "snoozed" &&
                            dose.snooze_until && (
                              <small className="dose-snooze-time">
                                Until {formatTime(dose.snooze_until)}
                              </small>
                            )}
                        </td>

                        <td>
                          {(dose.status === "pending" ||
                            dose.status === "snoozed") && (
                            <div className="dose-action-buttons">

                              <button
                                className="dose-taken-button"
                                disabled={busy}
                                onClick={() =>
                                  updateDose(dose.id, "taken")
                                }
                              >
                                <CheckCircle2 size={15} />
                                Taken
                              </button>

                              <button
                                className="dose-missed-button"
                                disabled={busy}
                                onClick={() =>
                                  updateDose(dose.id, "missed")
                                }
                              >
                                <XCircle size={15} />
                                Missed
                              </button>

                              <button
                                className="dose-snooze-button"
                                disabled={busy}
                                onClick={() =>
                                  updateDose(dose.id, "snooze", {
                                    snooze_minutes: 10,
                                  })
                                }
                              >
                                <Clock3 size={15} />
                                Snooze
                              </button>

                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

        </section>
      </div>
    </div>
  );
}

export default DoseTracking;
