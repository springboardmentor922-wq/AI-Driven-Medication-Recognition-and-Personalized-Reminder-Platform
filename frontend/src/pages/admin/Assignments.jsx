import { useCallback, useEffect, useState } from "react";
import { Link2, PlusCircle, Trash2 } from "lucide-react";
import AdminLayout from "../../layouts/AdminLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { adminService } from "../../services/caregiverService";

function AssignModal({ patients, caregivers, onClose, onSaved }) {
  const [caregiverId, setCaregiverId] = useState("");
  const [patientId, setPatientId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(""); setSubmitting(true);
    try { await adminService.createAssignment(caregiverId, patientId); onSaved(); }
    catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card" style={{ maxWidth: 440 }}>
        <div className="modal-header"><h2 style={{ fontWeight: 700 }}>New Caregiver Assignment</h2><button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button></div>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Select Caregiver *</label>
            <select required value={caregiverId} onChange={(e) => setCaregiverId(e.target.value)}>
              <option value="">— Choose caregiver —</option>
              {caregivers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.email})</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Select Patient *</label>
            <select required value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              <option value="">— Choose patient —</option>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.email})</option>)}
            </select>
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting || !caregiverId || !patientId}>
              {submitting ? "Assigning…" : "Create Assignment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminAssignments() {
  const [assignments, setAssignments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [caregivers, setCaregivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAssign, setShowAssign] = useState(false);
  const [updating, setUpdating] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, p, c] = await Promise.all([adminService.getAssignments(), adminService.getPatients(), adminService.getCaregivers()]);
      setAssignments(a.results || a);
      setPatients(p);
      setCaregivers(c);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleToggleStatus = async (assignment) => {
    const newStatus = assignment.status === "active" ? "inactive" : "active";
    setUpdating((u) => ({ ...u, [assignment.id]: true }));
    try { await adminService.updateAssignmentStatus(assignment.id, newStatus); load(); }
    catch (e) { alert(e.message); }
    finally { setUpdating((u) => ({ ...u, [assignment.id]: false })); }
  };

  const handleDelete = async (id) => {
    if (!confirm("Permanently remove this assignment?")) return;
    try { await adminService.deleteAssignment(id); load(); }
    catch (e) { alert(e.message); }
  };

  const active = assignments.filter((a) => a.status === "active").length;
  const inactive = assignments.filter((a) => a.status === "inactive").length;

  return (
    <AdminLayout title="Caregiver Assignments" subtitle="Connect caregivers with patients">
      {error && <div className="alert alert-error">{error}</div>}

      <div className="stats-grid" style={{ marginBottom: 20 }}>
        {[["Total Assignments", assignments.length, "blue"], ["Active", active, "green"], ["Inactive", inactive, "amber"], ["Caregivers", caregivers.length, "red"]].map(([lbl, val, clr]) => (
          <div key={lbl} className="stat-card"><div><div className="stat-label">{lbl}</div><div className="stat-value">{val}</div></div><div className={`stat-icon ${clr}`}><Link2 size={22} /></div></div>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">All Assignments</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAssign(true)}><PlusCircle size={14} /> New Assignment</button>
        </div>

        {loading ? <div className="empty-state">Loading…</div> : assignments.length === 0 ? (
          <div className="empty-state">
            <Link2 size={36} style={{ opacity: 0.3, marginBottom: 10 }} />
            <div>No assignments yet.</div>
            <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => setShowAssign(true)}><PlusCircle size={14} /> Create First Assignment</button>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Caregiver</th><th>Patient</th><th>Status</th><th>Assigned On</th><th>Actions</th></tr></thead>
              <tbody>
                {assignments.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.caregiver_name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{a.caregiver_email}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.patient_name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{a.patient_email}</div>
                    </td>
                    <td><StatusBadge status={a.status} /></td>
                    <td style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>{new Date(a.assigned_at).toLocaleDateString()}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className={`btn btn-sm ${a.status === "active" ? "btn-warning" : "btn-success"}`}
                          onClick={() => handleToggleStatus(a)} disabled={updating[a.id]}>
                          {a.status === "active" ? "Deactivate" : "Reactivate"}
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(a.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAssign && <AssignModal patients={patients} caregivers={caregivers} onClose={() => setShowAssign(false)} onSaved={() => { setShowAssign(false); load(); }} />}
    </AdminLayout>
  );
}
