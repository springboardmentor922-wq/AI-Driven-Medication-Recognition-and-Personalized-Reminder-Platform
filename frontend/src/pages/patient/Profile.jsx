import { useEffect, useState } from "react";
import { Save, User } from "lucide-react";
import PatientLayout from "../../layouts/PatientLayout";
import { useAuth } from "../../context/AuthContext";
import { patientService } from "../../services/patientService";

export default function PatientProfile() {
  const { updateLocalUserName } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [conditionForm, setConditionForm] = useState({ condition_name: "", notes: "" });
  const [addingCond, setAddingCond] = useState(false);

  useEffect(() => {
    patientService.getProfile()
      .then((p) => { setProfile(p); setForm({ name: p.name, contact_number: p.contact_number, emergency_contact: p.emergency_contact, blood_group: p.blood_group, address: p.address, date_of_birth: p.date_of_birth || "" }); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true); setError(""); setSuccess("");
    try {
      const updated = await patientService.updateProfile(form);
      setProfile(updated);
      updateLocalUserName(form.name);
      setSuccess("Profile updated successfully.");
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const handleAddCondition = async (e) => {
    e.preventDefault(); setAddingCond(true);
    try {
      await patientService.addCondition(conditionForm);
      const p = await patientService.getProfile();
      setProfile(p);
      setConditionForm({ condition_name: "", notes: "" });
    } catch (err) { alert(err.message); }
    finally { setAddingCond(false); }
  };

  const handleDeleteCondition = async (id) => {
    if (!confirm("Remove this health condition?")) return;
    try {
      await patientService.deleteCondition(id);
      setProfile((p) => ({ ...p, health_conditions: p.health_conditions.filter((c) => c.id !== id) }));
    } catch (err) { alert(err.message); }
  };

  if (loading) return <PatientLayout title="My Profile"><div className="empty-state">Loading…</div></PatientLayout>;

  return (
    <PatientLayout title="My Profile" subtitle="Manage your personal details and health information">
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="two-col-grid">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><User size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />Personal Details</h2>
            {profile?.age && <span className="badge badge-info">Age: {profile.age}</span>}
          </div>
          <form onSubmit={handleSave}>
            <div className="form-grid">
              {[["name", "Full Name", "text"], ["contact_number", "Contact Number", "text"],
                ["emergency_contact", "Emergency Contact", "text"], ["blood_group", "Blood Group", "text"],
                ["date_of_birth", "Date of Birth", "date"]].map(([k, lbl, t]) => (
                <div key={k} className="form-group">
                  <label>{lbl}</label>
                  <input type={t} value={form[k] || ""} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
                </div>
              ))}
              <div className="form-group full">
                <label>Address</label>
                <textarea rows={2} value={form.address || ""} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={15} /> {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="card-title">Health Conditions</h2></div>
          <form onSubmit={handleAddCondition} style={{ marginBottom: 16 }}>
            <div className="form-group">
              <label>Condition Name</label>
              <input required value={conditionForm.condition_name} onChange={(e) => setConditionForm((f) => ({ ...f, condition_name: e.target.value }))} placeholder="e.g. Type 2 Diabetes" />
            </div>
            <div className="form-group">
              <label>Notes</label>
              <input value={conditionForm.notes} onChange={(e) => setConditionForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Optional notes" />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={addingCond}>
              {addingCond ? "Adding…" : "+ Add Condition"}
            </button>
          </form>
          {(profile?.health_conditions || []).length === 0 ? (
            <div style={{ color: "var(--text-muted)", fontSize: "0.88rem" }}>No health conditions recorded.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {profile.health_conditions.map((c) => (
                <div key={c.id} style={{ background: "#f8fafc", borderRadius: 8, padding: "10px 12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{c.condition_name}</div>
                    {c.notes && <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{c.notes}</div>}
                  </div>
                  <button className="btn btn-danger btn-sm" onClick={() => handleDeleteCondition(c.id)}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PatientLayout>
  );
}
