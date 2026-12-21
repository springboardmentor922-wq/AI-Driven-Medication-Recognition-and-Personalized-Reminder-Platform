import ModuleHeader from "../components/ModuleHeader";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  UserRound,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  AlertCircle,
  Link2,
  CalendarDays,
  ArrowRightLeft,
} from "lucide-react";
import api from "../api/client";
import "./Assignments.css";

const STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "rejected", label: "Rejected" },
  { value: "revoked", label: "Revoked" },
];

const getStatusClass = (status) =>
  `assignment-status assignment-status-${status}`;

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

const getInitials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

export default function Assignments() {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAssignments = useCallback(async (showRefresh = false) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get("/admin/assignments/");
      const data = response.data;

      const records = Array.isArray(data)
        ? data
        : Array.isArray(data?.results)
          ? data.results
          : [];

      setAssignments(records);
    } catch (err) {
      console.error("Failed to load caregiver assignments:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load caregiver assignments. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const counts = useMemo(() => {
    return {
      total: assignments.length,
      pending: assignments.filter((item) => item.status === "pending").length,
      active: assignments.filter((item) => item.status === "active").length,
      rejected: assignments.filter((item) => item.status === "rejected").length,
      revoked: assignments.filter((item) => item.status === "revoked").length,
    };
  }, [assignments]);

  const filteredAssignments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return assignments.filter((item) => {
      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;

      const searchableText = [
        item.patient_name,
        item.patient_email,
        item.caregiver_name,
        item.caregiver_email,
        item.relationship,
        item.status,
        item.id,
      ]
        .join(" ")
        .toLowerCase();

      return matchesStatus && (!query || searchableText.includes(query));
    });
  }, [assignments, search, statusFilter]);

  const updateAssignmentStatus = async (assignment, nextStatus) => {
    if (!nextStatus || nextStatus === assignment.status) return;

    const nextLabel =
      STATUS_OPTIONS.find((option) => option.value === nextStatus)?.label ||
      nextStatus;

    const confirmed = window.confirm(
      `Change this caregiver assignment to "${nextLabel}"?`
    );

    if (!confirmed) return;

    try {
      setUpdatingId(assignment.id);
      setError("");
      setSuccess("");

      await api.patch(`/admin/assignments/${assignment.id}/status/`, {
        status: nextStatus,
      });

      setAssignments((previous) =>
        previous.map((item) =>
          item.id === assignment.id
            ? { ...item, status: nextStatus }
            : item
        )
      );

      setSuccess(`Assignment #${assignment.id} updated to ${nextLabel}.`);
    } catch (err) {
      console.error("Failed to update assignment:", err);

      const responseData = err.response?.data;
      const message =
        responseData?.detail ||
        responseData?.status?.[0] ||
        "Unable to update this assignment. Please try again.";

      setError(message);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="dashboard-content admin-assignments-page">
      <ModuleHeader
  badge="ADMINISTRATION"
  title="Caregiver Assignments"
  description="Monitor patient-caregiver relationships and manage assignment statuses across PillSync."
  icon={Users}
  actions={
    <button
      type="button"
      className="refresh-button"
      onClick={() => loadAssignments(true)}
      disabled={refreshing}
    >
      <RefreshCw
        size={16}
        className={refreshing ? "assignment-spinning" : ""}
      />
      {refreshing ? "Refreshing..." : "Refresh"}
    </button>
  }
/>

      {error && (
        <div className="assignment-alert assignment-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="assignment-alert assignment-alert-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess("")}>
            Dismiss
          </button>
        </div>
      )}

      <div className="assignment-summary-grid">
        <div className="assignment-summary-card">
          <div className="assignment-summary-icon total">
            <Users size={21} />
          </div>
          <div>
            <span>Total Assignments</span>
            <strong>{counts.total}</strong>
            <small>All recorded relationships</small>
          </div>
        </div>

        <div className="assignment-summary-card">
          <div className="assignment-summary-icon active">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Active</span>
            <strong>{counts.active}</strong>
            <small>Currently active relationships</small>
          </div>
        </div>

        <div className="assignment-summary-card">
          <div className="assignment-summary-icon pending">
            <Clock size={21} />
          </div>
          <div>
            <span>Pending</span>
            <strong>{counts.pending}</strong>
            <small>Awaiting a decision</small>
          </div>
        </div>

        <div className="assignment-summary-card">
          <div className="assignment-summary-icon rejected">
            <XCircle size={21} />
          </div>
          <div>
            <span>Rejected / Revoked</span>
            <strong>{counts.rejected + counts.revoked}</strong>
            <small>
              {counts.rejected} rejected · {counts.revoked} revoked
            </small>
          </div>
        </div>
      </div>

      <section className="assignment-panel">
        <div className="assignment-panel-heading">
          <div>
            <h2>Assignment Records</h2>
            <p>
              Review the patient and caregiver details and update relationship
              status.
            </p>
          </div>

          <span className="assignment-record-count">
            {filteredAssignments.length} of {assignments.length} records
          </span>
        </div>

        <div className="assignment-toolbar">
          <div className="assignment-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search patient, caregiver, email or relationship..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            className="assignment-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter assignments by status"
          >
            <option value="all">All statuses</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="assignment-state">
            <RefreshCw size={25} className="assignment-spinning" />
            <p>Loading caregiver assignments...</p>
          </div>
        ) : filteredAssignments.length === 0 ? (
          <div className="assignment-state">
            <Users size={30} />
            <h3>No assignments found</h3>
            <p>
              {assignments.length === 0
                ? "There are currently no caregiver assignments."
                : "Try changing your search or status filter."}
            </p>
          </div>
        ) : (
          <div className="assignment-table-wrapper">
            <table className="assignment-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Caregiver</th>
                  <th>Relationship</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Last Updated</th>
                  <th>Manage</th>
                </tr>
              </thead>

              <tbody>
                {filteredAssignments.map((assignment) => (
                  <tr key={assignment.id}>
                    <td>
                      <div className="assignment-person">
                        <div className="assignment-avatar patient">
                          {getInitials(assignment.patient_name)}
                        </div>
                        <div>
                          <strong>{assignment.patient_name || "Unknown"}</strong>
                          <span>{assignment.patient_email || "—"}</span>
                          <small>Patient ID: {assignment.patient}</small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="assignment-person">
                        <div className="assignment-avatar caregiver">
                          {getInitials(assignment.caregiver_name)}
                        </div>
                        <div>
                          <strong>
                            {assignment.caregiver_name || "Unknown"}
                          </strong>
                          <span>{assignment.caregiver_email || "—"}</span>
                          <small>
                            Caregiver ID: {assignment.caregiver}
                          </small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="assignment-relationship">
                        {assignment.relationship || "Not specified"}
                      </span>
                    </td>

                    <td>
                      <span className={getStatusClass(assignment.status)}>
                        {assignment.status || "unknown"}
                      </span>
                    </td>

                    <td>
                      <div className="assignment-date">
                        <CalendarDays size={14} />
                        {formatDate(assignment.created_at)}
                      </div>
                    </td>

                    <td>
                      <div className="assignment-date">
                        <CalendarDays size={14} />
                        {formatDate(assignment.updated_at)}
                      </div>
                    </td>

                    <td>
                      <div className="assignment-manage">
                        <select
                          value={assignment.status}
                          disabled={updatingId === assignment.id}
                          onChange={(event) =>
                            updateAssignmentStatus(
                              assignment,
                              event.target.value
                            )
                          }
                          aria-label={`Change status for assignment ${assignment.id}`}
                        >
                          {STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>

                        {updatingId === assignment.id && (
                          <RefreshCw
                            size={15}
                            className="assignment-spinning"
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="assignment-footer-note">
        <ArrowRightLeft size={17} />
        <span>
          Status changes are saved to the platform. Review the selected
          relationship carefully before confirming an update.
        </span>
      </div>
    </div>
  );
}
