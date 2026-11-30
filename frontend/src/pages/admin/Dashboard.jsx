import { useCallback, useEffect, useState } from "react";
import { PlusCircle, ShieldCheck, ToggleLeft, ToggleRight, Trash2, Users } from "lucide-react";
import AdminLayout from "../../layouts/AdminLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { adminService } from "../../services/caregiverService";

function CreateUserModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "patient", contact_number: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(""); setSubmitting(true);
    try { await adminService.createUser(form); onCreated(); }
    catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card" style={{ maxWidth: 480 }}>
        <div className="modal-header"><h2 style={{ fontWeight: 700 }}>Create New User</h2><button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button></div>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group"><label>Full Name *</label><input required value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div className="form-group"><label>Email *</label><input required type="email" value={form.email} onChange={(e) => set("email", e.target.value)} /></div>
          <div className="form-group"><label>Password *</label><input required type="password" minLength={8} value={form.password} onChange={(e) => set("password", e.target.value)} /></div>
          <div className="form-group"><label>Role *</label>
            <select value={form.role} onChange={(e) => set("role", e.target.value)}>
              <option value="patient">Patient</option>
              <option value="caregiver">Caregiver</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="form-group"><label>Contact Number</label><input value={form.contact_number} onChange={(e) => set("contact_number", e.target.value)} /></div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Creating…" : "Create User"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [roleFilter, setRoleFilter] = useState("");
  const [toggling, setToggling] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try { const data = await adminService.getUsers(); setUsers(data.results || data); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleToggleActive = async (user) => {
    setToggling((t) => ({ ...t, [user.id]: true }));
    try { await adminService.toggleUserActive(user.id, !user.is_active); load(); }
    catch (e) { alert(e.message); }
    finally { setToggling((t) => ({ ...t, [user.id]: false })); }
  };

  const filtered = roleFilter ? users.filter((u) => u.role === roleFilter) : users;
  const stats = { total: users.length, patients: users.filter((u) => u.role === "patient").length, caregivers: users.filter((u) => u.role === "caregiver").length, admins: users.filter((u) => u.role === "admin").length };

  return (
    <AdminLayout title="Administration" subtitle="User management and system oversight">
      {error && <div className="alert alert-error">{error}</div>}

      <div className="stats-grid" style={{ marginBottom: 20 }}>
        {[["Total Users", stats.total, "blue"], ["Patients", stats.patients, "green"], ["Caregivers", stats.caregivers, "amber"], ["Admins", stats.admins, "red"]].map(([lbl, val, clr]) => (
          <div key={lbl} className="stat-card"><div><div className="stat-label">{lbl}</div><div className="stat-value">{val}</div></div><div className={`stat-icon ${clr}`}><Users size={22} /></div></div>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[["", "All"], ["patient", "Patients"], ["caregiver", "Caregivers"], ["admin", "Admins"]].map(([v, l]) => (
              <button key={v} className={`btn btn-sm ${roleFilter === v ? "btn-primary" : "btn-secondary"}`} onClick={() => setRoleFilter(v)}>{l}</button>
            ))}
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>
            <PlusCircle size={14} /> Create User
          </button>
        </div>

        {loading ? <div className="empty-state">Loading…</div> : filtered.length === 0 ? (
          <div className="empty-state">No users found.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{u.name}</td>
                    <td style={{ color: "var(--text-secondary)" }}>{u.email}</td>
                    <td><StatusBadge status={u.role} /></td>
                    <td><StatusBadge status={u.is_active ? "active" : "inactive"} /></td>
                    <td style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>{new Date(u.created_at).toLocaleDateString()}</td>
                    <td>
                      <button className={`btn btn-sm ${u.is_active ? "btn-warning" : "btn-success"}`} onClick={() => handleToggleActive(u)} disabled={toggling[u.id]}>
                        {u.is_active ? <><ToggleRight size={13} /> Deactivate</> : <><ToggleLeft size={13} /> Activate</>}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {showCreate && <CreateUserModal onClose={() => setShowCreate(false)} onCreated={() => { setShowCreate(false); load(); }} />}
    </AdminLayout>
  );
}
