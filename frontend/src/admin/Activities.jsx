
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Search,
  RefreshCw,
  Clock,
  UserRound,
  Users,
  ShieldCheck,
  FileText,
  AlertCircle,
  LoaderCircle,
  Filter,
  ChevronDown,
  CalendarDays,
} from "lucide-react";

import api from "../api/client";
import ModuleHeader from "../components/ModuleHeader";
import "./Activities.css";

const extractActivities = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.activities)) return data.activities;
  return [];
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatAction = (action) => {
  if (!action) return "General activity";

  return String(action)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const getActionClass = (action) => {
  const value = String(action || "").toLowerCase();

  if (value.includes("delete") || value.includes("deactiv") ||
      value.includes("reject") || value.includes("revoke")) {
    return "activity-action-danger";
  }

  if (value.includes("create") || value.includes("register") ||
      value.includes("activ") || value.includes("approve")) {
    return "activity-action-success";
  }

  if (value.includes("update") || value.includes("edit") ||
      value.includes("change")) {
    return "activity-action-info";
  }

  return "activity-action-neutral";
};

export default function Activities() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedAction, setSelectedAction] = useState("all");

  const loadActivities = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get("/admin/activities/");
      const records = extractActivities(response.data);

      setActivities(records);
    } catch (err) {
      console.error("Failed to load platform activities:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to load platform activities. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const actionTypes = useMemo(() => {
    return [
      ...new Set(
        activities
          .map((item) => item.action)
          .filter(Boolean)
      ),
    ].sort();
  }, [activities]);

  const filteredActivities = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    return activities.filter((item) => {
      const searchableText = [
        item.actor_name,
        item.target_user_name,
        item.action,
        item.description,
        JSON.stringify(item.metadata || {}),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !query || searchableText.includes(query);

      const matchesAction =
        selectedAction === "all" ||
        item.action === selectedAction;

      return matchesSearch && matchesAction;
    });
  }, [activities, searchTerm, selectedAction]);

  const uniqueActors = useMemo(() => {
    return new Set(
      activities
        .map((item) => item.actor_name)
        .filter(Boolean)
    ).size;
  }, [activities]);

  const uniqueActions = actionTypes.length;

  const latestActivity = activities.length
    ? formatDate(activities[0].created_at)
    : "No activity yet";

  return (
    <div className="dashboard-content admin-activities-page">
      <ModuleHeader
        badge="ADMINISTRATION"
        title="Platform Activities"
        description="Monitor important actions and maintain visibility across the PillSync platform."
        icon={Activity}
        actions={
          <button
            type="button"
            className="refresh-button"
            onClick={() => loadActivities(true)}
            disabled={refreshing}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "activity-spinning" : ""}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        }
      />

      <section className="activity-metrics-grid">
        <div className="activity-metric-card">
          <div className="activity-metric-icon activity-metric-teal">
            <Activity size={21} />
          </div>
          <div>
            <span>Total Activities</span>
            <strong>{activities.length}</strong>
            <small>Recorded platform events</small>
          </div>
        </div>

        <div className="activity-metric-card">
          <div className="activity-metric-icon activity-metric-blue">
            <UserRound size={21} />
          </div>
          <div>
            <span>Unique Actors</span>
            <strong>{uniqueActors}</strong>
            <small>Users who performed actions</small>
          </div>
        </div>

        <div className="activity-metric-card">
          <div className="activity-metric-icon activity-metric-purple">
            <FileText size={21} />
          </div>
          <div>
            <span>Action Types</span>
            <strong>{uniqueActions}</strong>
            <small>Distinct recorded action types</small>
          </div>
        </div>

        <div className="activity-metric-card">
          <div className="activity-metric-icon activity-metric-orange">
            <Clock size={21} />
          </div>
          <div>
            <span>Latest Activity</span>
            <strong className="activity-latest-value">
              {activities.length ? "Available" : "—"}
            </strong>
            <small>{latestActivity}</small>
          </div>
        </div>
      </section>

      <section className="activity-panel">
        <div className="activity-panel-heading">
          <div>
            <h2>Activity Records</h2>
            <p>
              Review actions performed by users across the platform.
            </p>
          </div>

          <span className="activity-record-count">
            {filteredActivities.length} Records
          </span>
        </div>

        <div className="activity-toolbar">
          <div className="activity-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search actor, user, description..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>

          <div className="activity-filter">
            <Filter size={16} />
            <select
              value={selectedAction}
              onChange={(event) => setSelectedAction(event.target.value)}
            >
              <option value="all">All action types</option>
              {actionTypes.map((action) => (
                <option key={action} value={action}>
                  {formatAction(action)}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </div>
        </div>

        {loading ? (
          <div className="activity-state">
            <LoaderCircle className="activity-spinning" size={30} />
            <p>Loading platform activities...</p>
          </div>
        ) : error ? (
          <div className="activity-state activity-error-state">
            <AlertCircle size={30} />
            <h3>Unable to load activities</h3>
            <p>{error}</p>
            <button
              type="button"
              className="activity-retry-button"
              onClick={() => loadActivities()}
            >
              <RefreshCw size={15} />
              Try Again
            </button>
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="activity-state">
            <FileText size={34} />
            <h3>
              {activities.length
                ? "No matching activities"
                : "No activities recorded yet"}
            </h3>
            <p>
              {activities.length
                ? "Try changing your search or action filter."
                : "Platform activity records will appear here when actions are logged."}
            </p>
          </div>
        ) : (
          <div className="activity-table-wrapper">
            <table className="activity-table">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Performed By</th>
                  <th>Target User</th>
                  <th>Action</th>
                  <th>Date & Time</th>
                </tr>
              </thead>

              <tbody>
                {filteredActivities.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="activity-description-cell">
                        <span className="activity-row-icon">
                          <Activity size={17} />
                        </span>
                        <div>
                          <strong>
                            {item.description || formatAction(item.action)}
                          </strong>
                          {item.metadata &&
                            Object.keys(item.metadata).length > 0 && (
                              <details className="activity-metadata">
                                <summary>View details</summary>
                                <pre>
                                  {JSON.stringify(item.metadata, null, 2)}
                                </pre>
                              </details>
                            )}
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="activity-person-cell">
                        <UserRound size={15} />
                        <span>{item.actor_name || "System"}</span>
                      </div>
                    </td>

                    <td>
                      <div className="activity-person-cell">
                        <Users size={15} />
                        <span>{item.target_user_name || "—"}</span>
                      </div>
                    </td>

                    <td>
                      <span
                        className={`activity-action-badge ${getActionClass(
                          item.action
                        )}`}
                      >
                        {formatAction(item.action)}
                      </span>
                    </td>

                    <td>
                      <div className="activity-date-cell">
                        <CalendarDays size={15} />
                        <span>{formatDate(item.created_at)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
