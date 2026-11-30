import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Eye, FileUp, Trash2 } from "lucide-react";
import PatientLayout from "../../layouts/PatientLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { patientService } from "../../services/patientService";


function ConfirmModal({ prescription, onClose, onConfirmed }) {
  const [items, setItems] = useState(
    (prescription.items || []).map((it) => ({
      ...it,
      review_status: "approved",
      initial_stock: 30,
      stock_unit: "tablets",
    }))
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const setField = (idx, key, val) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, [key]: val } : it))
    );
  };

  const addMedicine = () => {
    setItems((prev) => [
      ...prev,
      {
        medicine_name: "",
        strength: "",
        dosage: "1 tablet",
        frequency: "daily",
        duration: "",
        scheduled_time: "08:00",
        instructions: "",
        review_status: "approved",
        initial_stock: 30,
        stock_unit: "tablets",
      },
    ]);
  };

  const removeMedicine = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirm = async () => {
    const approvedItems = items.filter(
      (it) => it.review_status === "approved"
    );

    if (approvedItems.length === 0) {
      setError("Please add and approve at least one medicine.");
      return;
    }

    if (approvedItems.some((it) => !it.medicine_name.trim())) {
      setError("Please enter a medicine name for every approved item.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await patientService.confirmPrescription(prescription.id, items);
      onConfirmed();
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-card" style={{ maxWidth: 760 }}>
        <div className="modal-header">
          <h2 style={{ fontWeight: 700 }}>
            Review & Confirm Prescription
          </h2>
          <button
            className="btn btn-secondary btn-sm"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="alert alert-info" style={{ marginBottom: 16 }}>
          Review the extracted medicines or add medicines manually.
          Only approved medicines will be added to your medicines and schedules.
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {items.length === 0 && (
          <div className="empty-state">
            No medicines were automatically extracted.
            Click "Add Medicine" to enter one manually.
          </div>
        )}

        {items.map((it, idx) => (
          <div
            key={idx}
            style={{
              border: "1px solid var(--border-color)",
              borderRadius: 10,
              padding: 14,
              marginBottom: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <strong>Medicine {idx + 1}</strong>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    it.review_status === "approved"
                      ? "btn-success"
                      : "btn-secondary"
                  }`}
                  onClick={() =>
                    setField(idx, "review_status", "approved")
                  }
                >
                  ✓ Approve
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${
                    it.review_status === "rejected"
                      ? "btn-danger"
                      : "btn-secondary"
                  }`}
                  onClick={() =>
                    setField(idx, "review_status", "rejected")
                  }
                >
                  ✕ Reject
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => removeMedicine(idx)}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            </div>

            {it.review_status === "approved" && (
              <div className="form-grid" style={{ gap: 10 }}>
                {[
                  ["medicine_name", "Medicine Name"],
                  ["strength", "Strength"],
                  ["dosage", "Dosage"],
                  ["duration", "Duration"],
                  ["instructions", "Instructions"],
                ].map(([key, label]) => (
                  <div
                    key={key}
                    className="form-group"
                    style={{ marginBottom: 0 }}
                  >
                    <label style={{ fontSize: "0.78rem" }}>
                      {label}
                      {key === "medicine_name" ? " *" : ""}
                    </label>

                    <input
                      value={it[key] || ""}
                      onChange={(e) =>
                        setField(idx, key, e.target.value)
                      }
                      placeholder={`Enter ${label.toLowerCase()}`}
                      style={{
                        padding: "6px 10px",
                        fontSize: "0.85rem",
                      }}
                    />
                  </div>
                ))}

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: "0.78rem" }}>
                    Frequency
                  </label>

                  <select
                    value={it.frequency || "daily"}
                    onChange={(e) =>
                      setField(idx, "frequency", e.target.value)
                    }
                    style={{
                      padding: "6px 10px",
                      fontSize: "0.85rem",
                      width: "100%",
                    }}
                  >
                    <option value="daily">Daily</option>
                    <option value="alternate_days">Alternate Days</option>
                    <option value="weekly">Weekly</option>
                    <option value="as_needed">As Needed</option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: "0.78rem" }}>
                    Scheduled Time
                  </label>
                  <input
                    type="time"
                    value={it.scheduled_time || "08:00"}
                    onChange={(e) =>
                      setField(idx, "scheduled_time", e.target.value)
                    }
                    style={{
                      padding: "6px 10px",
                      fontSize: "0.85rem",
                    }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: "0.78rem" }}>
                    Initial Stock
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={it.initial_stock ?? 30}
                    onChange={(e) =>
                      setField(idx, "initial_stock", e.target.value)
                    }
                    style={{
                      padding: "6px 10px",
                      fontSize: "0.85rem",
                    }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontSize: "0.78rem" }}>
                    Stock Unit
                  </label>
                  <select
                    value={it.stock_unit || "tablets"}
                    onChange={(e) =>
                      setField(idx, "stock_unit", e.target.value)
                    }
                    style={{
                      padding: "6px 10px",
                      fontSize: "0.85rem",
                      width: "100%",
                    }}
                  >
                    <option value="tablets">Tablets</option>
                    <option value="capsules">Capsules</option>
                    <option value="ml">ML</option>
                    <option value="bottles">Bottles</option>
                    <option value="strips">Strips</option>
                    <option value="units">Units</option>
                  </select>
                </div>
              </div>
            )}

            {it.review_status === "rejected" && (
              <div className="alert alert-info">
                This medicine will not be added.
              </div>
            )}
          </div>
        ))}

        <button
          type="button"
          className="btn btn-secondary"
          onClick={addMedicine}
          style={{ marginTop: 4 }}
        >
          + Add Medicine
        </button>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
            marginTop: 20,
          }}
        >
          <button
            className="btn btn-secondary"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            className="btn btn-primary"
            onClick={handleConfirm}
            disabled={
              submitting ||
              !items.some(
                (it) => it.review_status === "approved"
              )
            }
          >
            <CheckCircle2 size={15} />
            {submitting
              ? "Adding medicines..."
              : "Confirm & Add Medicines"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PatientPrescriptions() {
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await patientService.getPrescriptions();
      setPrescriptions(data.results || data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    setUploading(true);
    setError("");
    try {
      await patientService.uploadPrescription(fd);
      load();
    } catch (err) { setError(err.message); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const openFile = async (id) => {
    try {
      const blob = await patientService.fetchPrescriptionBlob(id);
      window.open(URL.createObjectURL(blob));
    } catch (e) { alert(e.message); }
  };

  return (
    <PatientLayout title="Prescriptions" subtitle="Upload, review, and confirm your prescriptions">
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Upload New Prescription</div>
            <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: 2 }}>
              Supported formats: PDF, JPG, PNG, WEBP — max 10 MB
            </div>
          </div>
          <div>
            <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" style={{ display: "none" }} onChange={handleUpload} />
            <button className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={uploading}>
              <FileUp size={15} /> {uploading ? "Uploading…" : "Upload Prescription"}
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h2 className="card-title">My Prescriptions</h2></div>
        {loading ? <div className="empty-state">Loading…</div> : prescriptions.length === 0 ? (
          <div className="empty-state"><FileUp size={36} style={{ opacity: 0.3, marginBottom: 10 }} /><div>No prescriptions uploaded yet.</div></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>File Name</th><th>Uploaded</th><th>Status</th><th>Items Found</th><th>Actions</th></tr></thead>
              <tbody>
                {prescriptions.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}>{p.original_filename}</td>
                    <td>{new Date(p.uploaded_at).toLocaleDateString()}</td>
                    <td><StatusBadge status={p.processing_status} /></td>
                    <td>{p.items?.length || 0} items</td>
                    <td>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => openFile(p.id)}>
                          <Eye size={13} /> View
                        </button>
                        {p.processing_status !== "confirmed" && (
                          <button className="btn btn-primary btn-sm" onClick={() => setConfirmTarget(p)}>
                            <CheckCircle2 size={13} /> Review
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
      {confirmTarget && (
        <ConfirmModal prescription={confirmTarget} onClose={() => setConfirmTarget(null)} onConfirmed={() => { setConfirmTarget(null); load(); }} />
      )}
    </PatientLayout>
  );
}
