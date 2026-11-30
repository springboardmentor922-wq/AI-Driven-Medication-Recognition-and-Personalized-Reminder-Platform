import { useCallback, useEffect, useState } from "react";
import { Package } from "lucide-react";
import CaregiverLayout from "../../layouts/CaregiverLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { caregiverService } from "../../services/caregiverService";

export default function CaregiverStock() {
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [patientFilter, setPatientFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await caregiverService.getStock(patientFilter);
      setStocks(data.results || data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [patientFilter]);

  useEffect(() => { load(); }, [load]);

  const alertCount = stocks.filter((s) => s.needs_refill).length;
  const patientIds = [...new Set(stocks.map((s) => s.patient_id))];
  const patientNames = Object.fromEntries(stocks.map((s) => [s.patient_id, s.patient_name]));

  return (
    <CaregiverLayout title="Stock Refill Alerts" subtitle="Monitor medicine quantities for all assigned patients">
      {error && <div className="alert alert-error">{error}</div>}
      {!loading && alertCount > 0 && (
        <div className="alert alert-warning" style={{ marginBottom: 16 }}>
          ⚠️ <strong>{alertCount} medicine(s)</strong> across your patients need urgent refills.
        </div>
      )}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><Package size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />Medicine Stock Levels</h2>
          <select value={patientFilter} onChange={(e) => setPatientFilter(e.target.value)} style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid var(--border-color)" }}>
            <option value="">All Patients</option>
            {patientIds.map((id) => <option key={id} value={id}>{patientNames[id]}</option>)}
          </select>
        </div>
        {loading ? <div className="empty-state">Loading…</div> : stocks.length === 0 ? (
          <div className="empty-state"><Package size={36} style={{ opacity: 0.3, marginBottom: 10 }} /><div>No stock data available.</div></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Patient</th><th>Medicine</th><th>Remaining</th><th>Daily Use</th><th>Est. Days Left</th><th>Status</th></tr></thead>
              <tbody>
                {stocks.map((s) => (
                  <tr key={s.id} style={{ background: s.needs_refill ? "#fff9f0" : undefined }}>
                    <td style={{ fontWeight: 600 }}>{s.patient_name}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.medicine_name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{s.strength}</div>
                    </td>
                    <td style={{ color: s.needs_refill ? "var(--danger)" : "var(--success)", fontWeight: 700 }}>
                      {Number(s.quantity_remaining).toFixed(1)} {s.unit}
                    </td>
                    <td>{s.daily_consumption > 0 ? `${s.daily_consumption} ${s.unit}/day` : "As needed"}</td>
                    <td>{s.estimated_days_remaining != null ? `~${s.estimated_days_remaining} days` : "—"}</td>
                    <td><StatusBadge status={s.refill_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </CaregiverLayout>
  );
}
