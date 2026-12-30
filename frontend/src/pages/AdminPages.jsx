import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Eye, ShieldCheck, UserRound, UserRoundX, Users, X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import api, { getErrorMessage } from "../services/api.js";
import { Button, Card, EmptyState, Field, LoadingState, Notice, PageTitle } from "../components/UI.jsx";

function displayDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString();
}

function roleName(role) {
  return role ? `${role[0].toUpperCase()}${role.slice(1)}` : "—";
}

export function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/admin/dashboard")
      .then(({ data }) => setDashboard(data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const stats = dashboard?.summary;
  return <>
    <PageTitle
      eyebrow="ADMINISTRATION"
      title="Admin dashboard"
      description="Manage registered accounts and patient-caregiver connections."
      action={<Link className="button button-primary" to="/admin/assignments">Quick assign caregiver <ArrowRight size={16} /></Link>}
    />
    <Notice>{error}</Notice>
    {loading ? <LoadingState /> : stats && <>
      <div className="stat-grid admin-stat-grid">
        {[
          ["Total users", stats.total_users, Users, "blue-soft"],
          ["Total patients", stats.total_patients, UserRound, "teal"],
          ["Total caregivers", stats.total_caregivers, ShieldCheck, "purple"],
          ["Unassigned patients", stats.unassigned_patients, UserRoundX, "amber"],
        ].map(([label, value, Icon, color]) => <Card className="stat-card" key={label}>
          <span className={`soft-icon ${color}`}><Icon size={18} /></span>
          <div className="stat-value">{value}</div>
          <div className="muted">{label}</div>
        </Card>)}
      </div>

      <div className="dashboard-grid admin-dashboard-grid">
        <Card>
          <div className="card-heading">
            <div><div className="card-kicker">NEW ACCOUNTS</div><h2>Recently registered users</h2></div>
            <Link className="admin-text-link" to="/admin/users">Manage users <ArrowRight size={14} /></Link>
          </div>
          {dashboard.recent_users.length ? <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Registered</th></tr></thead>
              <tbody>{dashboard.recent_users.map((item) => <tr key={item.user_id}>
                <td>{item.full_name}</td><td>{item.email}</td><td><span className="role-badge">{roleName(item.role)}</span></td><td>{displayDate(item.created_at)}</td>
              </tr>)}</tbody>
            </table>
          </div> : <EmptyState title="No users registered">Registered accounts will appear here.</EmptyState>}
        </Card>

        <Card>
          <div className="card-heading">
            <div><div className="card-kicker">CURRENT CONNECTIONS</div><h2>Assignment overview</h2></div>
            <Link className="admin-text-link" to="/admin/assignments">View all <ArrowRight size={14} /></Link>
          </div>
          {dashboard.recent_assignments.length ? <div className="admin-assignment-overview">
            {dashboard.recent_assignments.map((item) => <div className="admin-overview-row" key={item.assignment_id}>
              <span className="soft-icon teal"><Users size={17} /></span>
              <div><strong>{item.patient_name}</strong><small>Caregiver: {item.caregiver_name}</small></div>
              <small>{displayDate(item.assigned_at)}</small>
            </div>)}
          </div> : <EmptyState title="No assignments yet">Assign a caregiver to make the patient visible in their dashboard.</EmptyState>}
          <Link className="admin-quick-link" to="/admin/assignments">Assign or change a caregiver <ArrowRight size={15} /></Link>
        </Card>
      </div>
    </>}
  </>;
}

function UserProfileDialog({ userId, onClose }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.get(`/admin/users/${userId}`)
      .then(({ data }) => { if (active) setProfile(data); })
      .catch((err) => { if (active) setError(getErrorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return <div className="admin-modal-backdrop" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-user-profile-title">
      <div className="admin-modal-heading">
        <div><div className="card-kicker">USER PROFILE</div><h2 id="admin-user-profile-title">{profile?.full_name || "Profile details"}</h2></div>
        <button className="admin-icon-button" type="button" aria-label="Close profile" onClick={onClose}><X size={18} /></button>
      </div>
      {loading ? <LoadingState /> : error ? <Notice>{error}</Notice> : profile && <>
        <div className="admin-profile-summary">
          <span className="avatar avatar-soft">{profile.full_name?.[0] || "U"}</span>
          <div><strong>{profile.email}</strong><small>{roleName(profile.role)} · {profile.is_active ? "Active account" : "Inactive account"}</small></div>
        </div>
        <dl className="admin-detail-grid">
          <div><dt>Registered</dt><dd>{displayDate(profile.created_at)}</dd></div>
          {profile.role === "patient" && <>
            <div><dt>Date of birth</dt><dd>{profile.profile?.date_of_birth || "Not provided"}</dd></div>
            <div><dt>Contact number</dt><dd>{profile.profile?.contact_number || "Not provided"}</dd></div>
          </>}
          {profile.role === "caregiver" && <div><dt>Contact number</dt><dd>{profile.profile?.contact_number || "Not provided"}</dd></div>}
        </dl>
        {profile.role === "patient" && <div className="admin-modal-section">
          <h3>Health conditions</h3>
          {profile.profile?.health_conditions?.length ? profile.profile.health_conditions.map((condition, index) => <div className="admin-condition" key={`${condition.condition_name}-${index}`}>
            <strong>{condition.condition_name}</strong>{condition.description && <p>{condition.description}</p>}
          </div>) : <p className="muted">No conditions recorded.</p>}
        </div>}
        {profile.role === "caregiver" && <div className="admin-modal-section">
          <h3>Assigned patients</h3>
          {profile.profile?.assigned_patients?.length ? profile.profile.assigned_patients.map((patient) => <div className="admin-condition" key={patient.patient_id}>
            <strong>{patient.full_name}</strong><p>{patient.email}</p>
          </div>) : <p className="muted">No patients assigned.</p>}
        </div>}
      </>}
    </section>
  </div>;
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyId, setBusyId] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");

  async function refresh() {
    const { data } = await api.get("/admin/users");
    setUsers(data.items || data);
  }

  useEffect(() => {
    refresh().catch((err) => setError(getErrorMessage(err))).finally(() => setLoading(false));
  }, []);

  const visible = users.filter((item) =>
    (role === "all" || item.role === role) &&
    `${item.full_name} ${item.email}`.toLowerCase().includes(query.trim().toLowerCase()));

  async function toggleAccount(item) {
    setBusyId(item.user_id);
    setError("");
    setSuccess("");
    try {
      await api.put(`/admin/users/${item.user_id}`, { is_active: !item.is_active });
      await refresh();
      setSuccess(`${item.full_name}'s account is now ${item.is_active ? "disabled" : "enabled"}.`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId("");
    }
  }

  return <>
    <PageTitle eyebrow="ADMINISTRATION" title="Manage users" description="Search registered accounts, view profile details, and manage account access." />
    <Notice>{error}</Notice><Notice kind="success">{success}</Notice>
    <Card>
      <div className="toolbar">
        <Field label="Search users" aria-label="Search users" placeholder="Name or email" value={query} onChange={(event) => setQuery(event.target.value)} />
        <label className="field role-filter"><span>Filter role</span><select value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="all">All roles</option><option value="patient">Patient</option><option value="caregiver">Caregiver</option><option value="admin">Admin</option>
        </select></label>
      </div>
      {loading ? <LoadingState /> : visible.length ? <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Registration date</th><th>Account</th><th>Actions</th></tr></thead>
          <tbody>{visible.map((item) => <tr key={item.user_id}>
            <td><div className="table-person"><span className="avatar avatar-soft">{item.full_name?.[0] || "U"}</span>{item.full_name}</div></td>
            <td>{item.email}</td><td><span className="role-badge">{roleName(item.role)}</span></td>
            <td>{displayDate(item.created_at)}</td>
            <td><span className={`status-badge ${item.is_active ? "" : "status-muted"}`}>{item.is_active ? "Active" : "Disabled"}</span></td>
            <td><div className="admin-row-actions">
              <Button variant="secondary" onClick={() => setSelectedUserId(item.user_id)}><Eye size={14} /> View profile</Button>
              <Button variant="quiet" disabled={busyId === item.user_id || item.user_id === currentUser?.user_id} onClick={() => toggleAccount(item)}>
                {busyId === item.user_id ? "Saving…" : item.is_active ? "Disable" : "Enable"}
              </Button>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title="No matching users">Try changing your search or role filter.</EmptyState>}
    </Card>
    {selectedUserId && <UserProfileDialog userId={selectedUserId} onClose={() => setSelectedUserId("")} />}
  </>;
}

export function AdminAssignmentsPage() {
  const [patients, setPatients] = useState([]);
  const [caregivers, setCaregivers] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [form, setForm] = useState({ caregiver_id: "", patient_id: "" });
  const [nextCaregiver, setNextCaregiver] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyAssignment, setBusyAssignment] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function refresh() {
    const [patientResult, caregiverResult, assignmentResult] = await Promise.all([
      api.get("/admin/patients"),
      api.get("/admin/caregivers"),
      api.get("/admin/assignments"),
    ]);
    setPatients(patientResult.data.items || []);
    setCaregivers(caregiverResult.data.items || []);
    setAssignments(assignmentResult.data.items || []);
  }

  useEffect(() => {
    refresh().catch((err) => setError(getErrorMessage(err))).finally(() => setLoading(false));
  }, []);

  const activeCaregivers = caregivers.filter((item) => item.is_active);
  const activePatients = patients.filter((item) => item.is_active);
  const assignableCaregivers = activeCaregivers.filter((caregiver) =>
    !form.patient_id || !assignments.some((item) =>
      item.patient_id === form.patient_id && item.caregiver_id === caregiver.caregiver_id));

  async function assign(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await api.post("/admin/assign-caregiver", form);
      setSuccess("Caregiver assigned to the patient.");
      setForm({ caregiver_id: "", patient_id: "" });
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function changeCaregiver(item) {
    const caregiverId = nextCaregiver[item.assignment_id];
    if (!caregiverId || caregiverId === item.caregiver_id) return;
    setBusyAssignment(item.assignment_id);
    setError("");
    setSuccess("");
    try {
      await api.put(`/admin/assignments/${item.assignment_id}`, { caregiver_id: caregiverId });
      setSuccess(`Caregiver changed for ${item.patient_name}.`);
      setNextCaregiver((current) => ({ ...current, [item.assignment_id]: "" }));
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyAssignment("");
    }
  }

  async function removeAssignment(item) {
    if (!window.confirm(`Remove ${item.caregiver_name}'s access to ${item.patient_name}?`)) return;
    setBusyAssignment(item.assignment_id);
    setError("");
    setSuccess("");
    try {
      await api.delete(`/admin/assignments/${item.assignment_id}`);
      setSuccess("Caregiver assignment removed.");
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyAssignment("");
    }
  }

  function availableCaregivers(assignment) {
    return activeCaregivers.filter((caregiver) =>
      caregiver.caregiver_id === assignment.caregiver_id ||
      !assignments.some((other) =>
        other.assignment_id !== assignment.assignment_id &&
        other.patient_id === assignment.patient_id &&
        other.caregiver_id === caregiver.caregiver_id));
  }

  return <>
    <PageTitle eyebrow="ADMINISTRATION" title="Patient-caregiver assignments" description="Review patient assignment status and control which caregivers can access each patient." />
    <Notice>{error}</Notice><Notice kind="success">{success}</Notice>
    <Card className="assignment-card" id="assign">
      <div className="card-kicker">CREATE ASSIGNMENT</div>
      <form className="assignment-form" onSubmit={assign}>
        <label className="field"><span>Caregiver</span><select required value={form.caregiver_id} onChange={(event) => setForm({ ...form, caregiver_id: event.target.value })}>
          <option value="">{assignableCaregivers.length ? "Choose a caregiver" : "No available caregiver"}</option>{assignableCaregivers.map((item) => <option value={item.caregiver_id} key={item.caregiver_id}>{item.full_name} · {item.email}</option>)}
        </select></label>
        <span className="assignment-arrow" aria-hidden="true">→</span>
        <label className="field"><span>Patient</span><select required value={form.patient_id} onChange={(event) => setForm({ patient_id: event.target.value, caregiver_id: "" })}>
          <option value="">Choose a patient</option>{activePatients.map((item) => <option value={item.patient_id} key={item.patient_id}>{item.full_name} · {item.email}</option>)}
        </select></label>
        <Button disabled={busy || !assignableCaregivers.length || !activePatients.length}>{busy ? "Assigning…" : "Assign caregiver"}</Button>
      </form>
      {(!activeCaregivers.length || !activePatients.length) && <p className="form-hint">An active caregiver and patient account are required to create an assignment.</p>}
    </Card>

    {loading ? <LoadingState /> : <div className="admin-roster-grid">
      <Card>
        <div className="card-heading"><div><div className="card-kicker">PATIENTS</div><h2>Assignment status</h2></div></div>
        {patients.length ? <div className="table-wrap"><table>
          <thead><tr><th>Patient</th><th>Caregiver</th><th>Status</th></tr></thead>
          <tbody>{patients.map((item) => {
            const activeNames = item.assigned_caregivers.filter((caregiver) => caregiver.is_active).map((caregiver) => caregiver.full_name);
            return <tr key={item.patient_id}>
              <td><div className="table-person">{item.full_name}</div><small className="admin-table-subtext">{item.email}</small></td>
              <td>{activeNames.length ? activeNames.join(", ") : "—"}</td>
              <td><span className={`status-badge ${item.is_assigned ? "" : "status-muted"}`}>{item.is_assigned ? "Assigned" : "Unassigned"}</span></td>
            </tr>;
          })}</tbody>
        </table></div> : <EmptyState title="No patients registered">Patient accounts will appear here.</EmptyState>}
      </Card>
      <Card>
        <div className="card-heading"><div><div className="card-kicker">CAREGIVERS</div><h2>Registered caregivers</h2></div></div>
        {caregivers.length ? <div className="table-wrap"><table>
          <thead><tr><th>Caregiver</th><th>Patients</th><th>Account</th></tr></thead>
          <tbody>{caregivers.map((item) => <tr key={item.caregiver_id}>
            <td><div className="table-person">{item.full_name}</div><small className="admin-table-subtext">{item.email}</small></td>
            <td>{item.assigned_patients_count}</td>
            <td><span className={`status-badge ${item.is_active ? "" : "status-muted"}`}>{item.is_active ? "Active" : "Disabled"}</span></td>
          </tr>)}</tbody>
        </table></div> : <EmptyState title="No caregivers registered">Caregiver accounts will appear here.</EmptyState>}
      </Card>
    </div>}

    <Card className="admin-current-assignments">
      <div className="card-heading"><div><div className="card-kicker">CURRENT ACCESS</div><h2>Manage assignments</h2></div></div>
      {loading ? <LoadingState /> : assignments.length ? <div className="table-wrap"><table>
        <thead><tr><th>Caregiver</th><th>Patient</th><th>Assigned</th><th>Change caregiver</th><th>Remove</th></tr></thead>
        <tbody>{assignments.map((item) => {
          const options = availableCaregivers(item);
          const selected = nextCaregiver[item.assignment_id] || "";
          return <tr key={item.assignment_id}>
            <td>{item.caregiver_name}</td><td>{item.patient_name}</td><td>{displayDate(item.assigned_at)}</td>
            <td><div className="admin-change-control">
              <label className="sr-only" htmlFor={`caregiver-${item.assignment_id}`}>New caregiver for {item.patient_name}</label>
              <select id={`caregiver-${item.assignment_id}`} value={selected} disabled={busyAssignment === item.assignment_id} onChange={(event) => setNextCaregiver((current) => ({ ...current, [item.assignment_id]: event.target.value }))}>
                <option value="">Choose caregiver</option>{options.map((caregiver) => <option value={caregiver.caregiver_id} key={caregiver.caregiver_id}>{caregiver.full_name}</option>)}
              </select>
              <Button variant="secondary" disabled={!selected || selected === item.caregiver_id || busyAssignment === item.assignment_id} onClick={() => changeCaregiver(item)}>
                {busyAssignment === item.assignment_id ? "Saving…" : "Change"}
              </Button>
            </div></td>
            <td><Button variant="quiet" disabled={busyAssignment === item.assignment_id} onClick={() => removeAssignment(item)}>
              {busyAssignment === item.assignment_id ? "Working…" : "Remove"}
            </Button></td>
          </tr>;
        })}</tbody>
      </table></div> : <EmptyState title="No assignments yet">Created caregiver-patient connections will appear here.</EmptyState>}
    </Card>
  </>;
}

export function AdminProfilePage() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({ full_name: "", email: "" });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!user?.user_id) return;
    api.get(`/admin/users/${user.user_id}`)
      .then(({ data }) => setForm({ full_name: data.full_name || "", email: data.email || "" }))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [user?.user_id]);

  async function saveProfile(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const { data } = await api.put(`/admin/users/${user.user_id}`, form);
      setForm({ full_name: data.full_name, email: data.email });
      await refreshUser();
      setSuccess("Profile updated.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageTitle eyebrow="ADMINISTRATION" title="My profile" description="Update the name and email address associated with your administrator account." />
    <Notice>{error}</Notice><Notice kind="success">{success}</Notice>
    <Card className="admin-profile-card">
      {loading ? <LoadingState /> : <form onSubmit={saveProfile}>
        <div className="admin-profile-summary">
          <span className="avatar avatar-blue">{form.full_name?.[0] || "A"}</span>
          <div><strong>Administrator</strong><small>Account profile</small></div>
        </div>
        <div className="admin-profile-fields">
          <Field label="Full name" autoComplete="name" required maxLength={120} value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
          <Field label="Email address" type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </div>
        <div className="form-actions"><Button disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button></div>
      </form>}
    </Card>
  </>;
}
