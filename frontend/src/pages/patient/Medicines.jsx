import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, PlusCircle, RefreshCw, XCircle } from "lucide-react";
import PatientLayout from "../../layouts/PatientLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { patientService } from "../../services/patientService";

const EMPTY_MED = {
  medicine_name: "", strength: "", dosage_instructions: "",
  purpose: "", composition: "", notes: "",
  initial_stock: "", stock_unit: "tablets", start_date: "",
  status: "active",
};

function MedicineModal({ medicine, onClose, onSaved }) {
  const isEdit = Boolean(medicine?.id);
  const [form, setForm] = useState(isEdit ? { ...medicine } : { ...EMPTY_MED });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (isEdit) {
        await patientService.updateMedicine(medicine.id, form);
      } else {
        await patientService.createMedicine(form);
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card">
        <div className="modal-header">
          <h2 style={{ fontWeight: 700 }}>{isEdit ? "Edit Medicine" : "Add New Medicine"}</h2>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>Medicine Name *</label>
              <input required value={form.medicine_name} onChange={(e) => set("medicine_name", e.target.value)} placeholder="e.g. Metformin" />
            </div>
            <div className="form-group">
              <label>Strength *</label>
              <input required value={form.strength} onChange={(e) => set("strength", e.target.value)} placeholder="e.g. 500 mg" />
            </div>
            <div className="form-group">
              <label>Dosage Instructions</label>
              <input value={form.dosage_instructions} onChange={(e) => set("dosage_instructions", e.target.value)} placeholder="e.g. 1 tablet after meals" />
            </div>
            <div className="form-group">
              <label>Purpose / Prescribed For</label>
              <input value={form.purpose} onChange={(e) => set("purpose", e.target.value)} placeholder="e.g. Blood glucose control" />
            </div>
            {!isEdit && (
              <>
                <div className="form-group">
                  <label>Initial Stock Quantity</label>
                  <input type="number" min="0" step="0.5" value={form.initial_stock} onChange={(e) => set("initial_stock", e.target.value)} placeholder="e.g. 30" />
                </div>
                <div className="form-group">
                  <label>Stock Unit</label>
                  <select value={form.stock_unit} onChange={(e) => set("stock_unit", e.target.value)}>
                    <option value="tablets">Tablets</option>
                    <option value="capsules">Capsules</option>
                    <option value="ml">ml (liquid)</option>
                    <option value="units">Units</option>
                    <option value="patches">Patches</option>
                    <option value="injections">Injections</option>
                  </select>
                </div>
              </>
            )}
            <div className="form-group">
              <label>Start Date</label>
              <input type="date" value={form.start_date || ""} onChange={(e) => set("start_date", e.target.value)} />
            </div>
            <div className="form-group">
              <label>Status</label>
              <select value={form.status} onChange={(e) => set("status", e.target.value)}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="discontinued">Discontinued</option>
              </select>
            </div>
            <div className="form-group full">
              <label>Composition / Ingredients</label>
              <input value={form.composition} onChange={(e) => set("composition", e.target.value)} placeholder="e.g. Metformin Hydrochloride 500 mg" />
            </div>
            <div className="form-group full">
              <label>Notes</label>
              <textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Any special notes…" />
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Saving…" : isEdit ? "Update Medicine" : "Add Medicine"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function PatientMedicines() {
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalMed, setModalMed] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState("active");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await patientService.getMedicines(statusFilter);
      setMedicines(data.results || data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleDiscontinue = async (id) => {
    if (!confirm("Mark this medicine as discontinued?")) return;
    try {
      await patientService.discontinueMedicine(id);
      load();
    } catch (e) { alert(e.message); }
  };

  return (
    <PatientLayout title="My Medicines" subtitle="Manage your medication list">
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card">
        <div className="card-header">
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {["active", "inactive", "discontinued", ""].map((s) => (
              <button key={s || "all"} type="button"
                className={`btn btn-sm ${statusFilter === s ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setStatusFilter(s)}>
                {s || "All"}
              </button>
            ))}
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => { setModalMed(null); setShowModal(true); }}>
            <PlusCircle size={15} /> Add Medicine
          </button>
        </div>
        {loading ? <div className="empty-state">Loading…</div> : medicines.length === 0 ? (
          <div className="empty-state">
            <Pill size={36} style={{ marginBottom: 10, opacity: 0.3 }} />
            <div>No medicines found.</div>
            <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => { setModalMed(null); setShowModal(true); }}>
              <PlusCircle size={15} /> Add First Medicine
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Medicine</th><th>Strength</th><th>Purpose</th>
                  <th>Stock</th><th>Schedules</th><th>Status</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {medicines.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{m.medicine_name}</div>
                      {m.dosage_instructions && <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{m.dosage_instructions}</div>}
                    </td>
                    <td>{m.strength}</td>
                    <td style={{ maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.purpose || "—"}</td>
                    <td>
                      <span style={{ fontWeight: 600, color: m.quantity_remaining <= 2 ? "var(--danger)" : "var(--success)" }}>
                        {m.quantity_remaining ?? 0} {m.unit || "tablets"}
                      </span>
                    </td>
                    <td>{m.schedule_count ?? 0} active</td>
                    <td><StatusBadge status={m.status} /></td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => { setModalMed(m); setShowModal(true); }}>Edit</button>
                        {m.status !== "discontinued" && (
                          <button className="btn btn-danger btn-sm" onClick={() => handleDiscontinue(m.id)}>
                            <XCircle size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {showModal && (
        <MedicineModal medicine={modalMed} onClose={() => setShowModal(false)} onSaved={() => { setShowModal(false); load(); }} />
      )}
    </PatientLayout>
  );
}
