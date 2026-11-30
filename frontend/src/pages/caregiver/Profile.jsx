import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import CaregiverLayout from "../../layouts/CaregiverLayout";
import { useAuth } from "../../context/AuthContext";
import { caregiverService } from "../../services/caregiverService";

export default function CaregiverProfile() {
  const { updateLocalUserName } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    caregiverService.getProfile()
      .then((p) => { setProfile(p); setForm({ name: p.name, contact_number: p.contact_number, relationship_notes: p.relationship_notes }); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true); setError(""); setSuccess("");
    try {
      const updated = await caregiverService.updateProfile(form);
      setProfile(updated);
      updateLocalUserName(form.name);
      setSuccess("Profile updated successfully.");
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  if (loading) return <CaregiverLayout title="My Profile"><div className="empty-state">Loading…</div></CaregiverLayout>;

  return (
    <CaregiverLayout title="My Profile" subtitle="Update your personal and notification settings">
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}
      <div className="two-col-grid">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 16 }}>Personal Details</h2>
          <form onSubmit={handleSave}>
            <div className="form-group"><label>Full Name</label><input value={form.name || ""} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></div>
            <div className="form-group"><label>Contact Number</label><input value={form.contact_number || ""} onChange={(e) => setForm((f) => ({ ...f, contact_number: e.target.value }))} /></div>
            <div className="form-group"><label>Relationship / Notes</label><input value={form.relationship_notes || ""} onChange={(e) => setForm((f) => ({ ...f, relationship_notes: e.target.value }))} placeholder="e.g. Primary family caregiver" /></div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn btn-primary" disabled={saving}><Save size={15} /> {saving ? "Saving…" : "Save Changes"}</button>
            </div>
          </form>
        </div>
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 16 }}>Account Information</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {[["Name", profile?.name], ["Email", profile?.email], ["Role", "Caregiver"]].map(([l, v]) => (
              <div key={l} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #f1f5f9", fontSize: "0.88rem" }}>
                <span style={{ color: "var(--text-muted)" }}>{l}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </CaregiverLayout>
  );
}
