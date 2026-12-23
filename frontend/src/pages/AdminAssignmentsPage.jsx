import { useCallback, useEffect, useState } from "react";
import api from "../api";

export default function AdminAssignmentsPage() {
  const [assignments, setAssignments] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const [assignmentResponse, userResponse] = await Promise.all([
      api.get("/admin/assignments"),
      api.get("/admin/users"),
    ]);
    setAssignments(assignmentResponse.data);
    setUsers(userResponse.data);
  }, []);

  useEffect(() => {
    let active = true;
    load()
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.detail || "Assignments could not load.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load]);

  async function revoke(assignment) {
    setBusyId(assignment.id);
    setError("");
    setMessage("");
    try {
      const { data } = await api.patch(`/admin/assignments/${assignment.id}`, { status: "rejected" });
      setAssignments((current) => current.map((item) => item.id === assignment.id ? data : item));
      setMessage(assignment.status === "active" ? "Caregiver access revoked." : "Assignment request rejected.");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Assignment could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  const userById = new Map(users.map((user) => [user.id, user]));

  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">CONSENT-BASED ACCESS</p><h1>Caregiver assignments</h1><p className="intro">Review requests and revoke existing links. Administrators cannot grant access without patient approval.</p></div>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <div className="panel">
        {loading ? <p className="loading-message">Loading assignments…</p> : assignments.length ? (
          <div className="table-scroll">
            <table>
              <thead><tr><th>Caregiver</th><th>Patient</th><th>Status</th><th>Requested</th><th>Action</th></tr></thead>
              <tbody>
                {assignments.map((assignment) => (
                  <tr key={assignment.id}>
                    <td>{userById.get(assignment.caregiver_id)?.full_name || "Unknown caregiver"}</td>
                    <td>{userById.get(assignment.patient_id)?.full_name || "Unknown patient"}</td>
                    <td><span className={`status-pill status-${assignment.status}`}>{assignment.status}</span></td>
                    <td>{new Date(assignment.created_at).toLocaleDateString()}</td>
                    <td>{assignment.status !== "rejected" && (
                      <button
                        type="button"
                        className="text-button danger-text"
                        disabled={busyId === assignment.id}
                        onClick={() => revoke(assignment)}
                      >
                        {busyId === assignment.id ? "Updating…" : assignment.status === "active" ? "Revoke access" : "Reject request"}
                      </button>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !error ? <p className="empty-state">No caregiver assignments found.</p> : null}
      </div>
    </section>
  );
}
