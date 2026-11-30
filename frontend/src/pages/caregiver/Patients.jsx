import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import CaregiverLayout from "../../layouts/CaregiverLayout";
import { caregiverService } from "../../services/caregiverService";

export default function CaregiverPatients() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    caregiverService.getAssignedPatients()
      .then((d) => setPatients(d.results || d))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <CaregiverLayout title="Assigned Patients" subtitle="View health details and medications for each patient">
      {error && <div className="alert alert-error">{error}</div>}
      <div className="two-col-grid">
        <div className="card">
          <div className="card-header"><h2 className="card-title"><Users size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />Patients Under Your Care</h2></div>
          {loading ? <div className="empty-state">Loading…</div> : patients.length === 0 ? (
            <div className="empty-state"><Users size={36} style={{ opacity: 0.3, marginBottom: 10 }} /><div>No patients assigned to you yet. Contact your administrator.</div></div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {patients.map((p) => (
                <button key={p.id} type="button" onClick={() => setSelected(p)}
                  style={{ width: "100%", textAlign: "left", border: `2px solid ${selected?.id === p.id ? "var(--primary)" : "var(--border-color)"}`, background: selected?.id === p.id ? "var(--primary-soft)" : "#f8fafc", borderRadius: 10, padding: "12px 14px", cursor: "pointer" }}>
                  <div style={{ fontWeight: 700 }}>{p.name}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 2 }}>
                    {p.email} · Age: {p.age ?? "—"} · {p.medicines?.length ?? 0} medicines
                  </div>
                  {(p.health_conditions || []).length > 0 && (
                    <div style={{ fontSize: "0.75rem", color: "var(--primary)", marginTop: 4 }}>
                      {p.health_conditions.map((c) => c.condition_name).join(" • ")}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {selected ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Profile Summary */}
            <div className="card">
              <h2 className="card-title" style={{ marginBottom: 12 }}>{selected.name}</h2>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 14px", fontSize: "0.86rem" }}>
                {[["Email", selected.email], ["Age", selected.age ?? "—"], ["Blood Group", selected.blood_group || "—"], ["Contact", selected.contact_number || "—"], ["Emergency", selected.emergency_contact || "—"]].map(([l, v]) => (
                  <div key={l}><span style={{ color: "var(--text-muted)" }}>{l}:</span> <strong>{v}</strong></div>
                ))}
              </div>
            </div>
            {/* Health Conditions */}
            {(selected.health_conditions || []).length > 0 && (
              <div className="card">
                <h2 className="card-title" style={{ marginBottom: 10 }}>Health Conditions</h2>
                {selected.health_conditions.map((c) => (
                  <div key={c.id} style={{ padding: "8px 0", borderBottom: "1px solid #f1f5f9" }}>
                    <div style={{ fontWeight: 600 }}>{c.condition_name}</div>
                    {c.notes && <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{c.notes}</div>}
                  </div>
                ))}
              </div>
            )}
            {/* Active Medicines */}
            <div className="card">
              <h2 className="card-title" style={{ marginBottom: 12 }}>Active Medicines</h2>
              {(selected.medicines || []).length === 0 ? (
                <div style={{ color: "var(--text-muted)", fontSize: "0.88rem" }}>No active medicines.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {selected.medicines.map((m) => (
                    <div key={m.id} style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: 8 }}>
                      <div style={{ fontWeight: 600 }}>{m.medicine_name} <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{m.strength}</span></div>
                      {m.purpose && <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{m.purpose}</div>}
                      {m.dosage_instructions && <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{m.dosage_instructions}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div className="empty-state"><Users size={40} style={{ opacity: 0.2, marginBottom: 12 }} /><div>Select a patient to view their details.</div></div>
          </div>
        )}
      </div>
    </CaregiverLayout>
  );
}
