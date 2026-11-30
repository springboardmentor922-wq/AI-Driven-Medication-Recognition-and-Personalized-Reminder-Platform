import { useCallback, useEffect, useState } from "react";
import { Package, PlusCircle } from "lucide-react";
import PatientLayout from "../../layouts/PatientLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { patientService } from "../../services/patientService";

function RefillModal({ stock, onClose, onSaved }) {
  const [addQty, setAddQty] = useState("");
  const [reason, setReason] = useState("Manual refill");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!addQty || isNaN(Number(addQty))) { setError("Enter a valid quantity."); return; }
    setSubmitting(true);
    setError("");
    try {
      await patientService.updateStock(stock.id, { add_quantity: Number(addQty), reason });
      onSaved();
    } catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 style={{ fontWeight: 700 }}>Update Stock — {stock.medicine_name}</h2>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>✕</button>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <div style={{ marginBottom: 16, background: "#f8fafc", borderRadius: 8, padding: "10px 14px" }}>
          <div style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>Current stock</div>
          <div style={{ fontSize: "1.5rem", fontWeight: 700 }}>{Number(stock.quantity_remaining).toFixed(1)} {stock.unit}</div>
          <div style={{ fontSize: "0.82rem", color: stock.needs_refill ? "var(--danger)" : "var(--success)" }}>{stock.refill_status}</div>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Add Quantity (use negative to deduct)</label>
            <input type="number" step="0.5" required value={addQty} onChange={(e) => setAddQty(e.target.value)} placeholder="e.g. 30" />
          </div>
          <div className="form-group">
            <label>Reason</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Saving…" : "Update Stock"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function PatientStock() {
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refillTarget, setRefillTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await patientService.getStock();
      setStocks(data.results || data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const alertCount = stocks.filter((s) => s.needs_refill).length;

  return (
    <PatientLayout title="Medicine Stock" subtitle="Monitor quantities and refill levels">
      {error && <div className="alert alert-error">{error}</div>}
      {!loading && alertCount > 0 && (
        <div className="alert alert-warning" style={{ marginBottom: 16 }}>
          ⚠️ <strong>{alertCount} medicine(s)</strong> need a refill (≤ 2 days of supply remaining).
        </div>
      )}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Stock Levels</h2>
          <span className="badge badge-info">{stocks.length} medicines tracked</span>
        </div>
        {loading ? <div className="empty-state">Loading stock…</div> : stocks.length === 0 ? (
          <div className="empty-state"><Package size={36} style={{ opacity: 0.3, marginBottom: 10 }} /><div>No stock records yet. Add medicines to begin tracking.</div></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Medicine</th><th>Remaining</th><th>Daily Use</th><th>Est. Days Left</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {stocks.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.medicine_name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{s.strength}</div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 700, color: s.needs_refill ? "var(--danger)" : "var(--success)" }}>
                        {Number(s.quantity_remaining).toFixed(1)} {s.unit}
                      </span>
                    </td>
                    <td>{s.daily_consumption > 0 ? `${s.daily_consumption} ${s.unit}` : "As needed"}</td>
                    <td>{s.estimated_days_remaining != null ? `~${s.estimated_days_remaining} days` : "—"}</td>
                    <td><StatusBadge status={s.refill_status} /></td>
                    <td>
                      <button className="btn btn-primary btn-sm" onClick={() => setRefillTarget(s)}>
                        <PlusCircle size={13} /> Refill
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {refillTarget && (
        <RefillModal stock={refillTarget} onClose={() => setRefillTarget(null)} onSaved={() => { setRefillTarget(null); load(); }} />
      )}
    </PatientLayout>
  );
}
