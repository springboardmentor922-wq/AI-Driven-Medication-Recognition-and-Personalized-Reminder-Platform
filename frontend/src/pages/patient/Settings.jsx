import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import PatientLayout from "../../layouts/PatientLayout";
import { patientService } from "../../services/patientService";

export default function PatientSettings() {
  const [prefs, setPrefs] = useState({ upcoming_dose_reminders: true, low_stock_alerts: true, missed_dose_alerts: true });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    patientService.getProfile().then((p) => {
      setPrefs({ upcoming_dose_reminders: p.upcoming_dose_reminders, low_stock_alerts: p.low_stock_alerts, missed_dose_alerts: p.missed_dose_alerts });
    }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true); setSuccess(""); setError("");
    try {
      await patientService.updateProfile(prefs);
      setSuccess("Notification preferences saved.");
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const toggle = (k) => setPrefs((p) => ({ ...p, [k]: !p[k] }));

  const PREFS = [
    ["upcoming_dose_reminders", "Upcoming Dose Reminders", "Get notified before a scheduled dose time"],
    ["low_stock_alerts", "Low Stock Alerts", "Alert when medicine stock drops below 2 days' supply"],
    ["missed_dose_alerts", "Missed Dose Alerts", "Alert when a dose passes without being marked taken"],
  ];

  return (
    <PatientLayout title="Settings" subtitle="Configure your notification preferences">
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}
      <div className="card" style={{ maxWidth: 560 }}>
        <h2 className="card-title" style={{ marginBottom: 20 }}>Notification Preferences</h2>
        {loading ? <div className="empty-state">Loading…</div> : (
          <>
            {PREFS.map(([k, label, desc]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 0", borderBottom: "1px solid var(--border-color)" }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{label}</div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>{desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(k)}
                  style={{ width: 44, height: 24, borderRadius: 999, border: "none", cursor: "pointer", background: prefs[k] ? "var(--success)" : "#cbd5e1", position: "relative", transition: "background 0.2s" }}
                >
                  <span style={{ position: "absolute", top: 2, left: prefs[k] ? 22 : 2, width: 20, height: 20, background: "#fff", borderRadius: "50%", transition: "left 0.2s", boxShadow: "0 1px 4px rgba(0,0,0,0.2)" }} />
                </button>
              </div>
            ))}
            <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end" }}>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                <Save size={15} /> {saving ? "Saving…" : "Save Preferences"}
              </button>
            </div>
          </>
        )}
      </div>
    </PatientLayout>
  );
}
