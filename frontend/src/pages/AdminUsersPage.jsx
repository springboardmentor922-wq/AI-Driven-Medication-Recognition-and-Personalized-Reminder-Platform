import { useEffect, useState } from "react";
import api from "../api";
import { useAuth } from "../auth/AuthContext";

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [role, setRole] = useState("all");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get("/admin/users", { params: role === "all" ? {} : { role } })
      .then(({ data }) => {
        if (active) setUsers(data);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.detail || "User directory could not load.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role]);

  async function toggleAccount(account) {
    setBusyId(account.id);
    setError("");
    setMessage("");
    try {
      const { data } = await api.patch(`/admin/users/${account.id}/status`, {
        is_active: !account.is_active,
      });
      setUsers((current) => current.map((item) => item.id === account.id ? data : item));
      setMessage(`${account.full_name}'s account is now ${data.is_active ? "active" : "inactive"}.`);
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Account status could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">ADMINISTRATION</p><h1>User directory</h1><p className="intro">Account list. Passwords and authentication secrets are never returned.</p></div>
        <label className="filter-label">
          Role
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="all">All roles</option>
            <option value="patient">Patients</option>
            <option value="caregiver">Caregivers</option>
            <option value="admin">Administrators</option>
          </select>
        </label>
      </div>
      {error && <p className="error-message">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <div className="panel">
        {loading ? (
          <p className="loading-message">Loading accounts…</p>
        ) : users.length ? (
          <div className="table-scroll">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Account</th><th>Action</th></tr></thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.full_name}</td>
                    <td>{user.email}</td>
                    <td><span className="status-pill">{user.role}</span></td>
                    <td>{user.is_active ? "Active" : "Inactive"}</td>
                    <td>{user.id !== currentUser?.id && (
                      <button
                        type="button"
                        className={user.is_active ? "text-button danger-text" : "text-button"}
                        disabled={busyId === user.id}
                        onClick={() => toggleAccount(user)}
                      >
                        {busyId === user.id ? "Updating…" : user.is_active ? "Deactivate" : "Activate"}
                      </button>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !error ? <p className="empty-state">No accounts found.</p> : null}
      </div>
    </section>
  );
}
