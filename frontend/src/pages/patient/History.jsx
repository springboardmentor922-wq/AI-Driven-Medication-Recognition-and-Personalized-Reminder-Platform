import { useCallback, useEffect, useState } from "react";
import { History } from "lucide-react";
import PatientLayout from "../../layouts/PatientLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { patientService } from "../../services/patientService";

function sevenDaysAgo() {
  const d = new Date(); d.setDate(d.getDate() - 6);
  return d.toISOString().split("T")[0];
}
const today = () => new Date().toISOString().split("T")[0];

export default function PatientHistory() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ start_date: sevenDaysAgo(), end_date: today(), status: "", medicine_id: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const d = await patientService.getDoseHistory(filters);
      setData(d);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  const summary = data?.summary || {};
  const results = data?.results || [];

  return (
    <PatientLayout title="Medication History" subtitle="Review your past dose records">
      {error && <div className="alert alert-error">{error}</div>}

      {/* Filters */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          {[["start_date", "From", "date"], ["end_date", "To", "date"]].map(([k, lbl, t]) => (
            <div key={k} className="form-group" style={{ marginBottom: 0 }}>
              <label>{lbl}</label>
              <input type={t} value={filters[k]} onChange={(e) => setFilters((f) => ({ ...f, [k]: e.target.value }))} />
            </div>
          ))}
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Status</label>
            <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
              <option value="">All</option>
              <option value="taken">Taken</option>
              <option value="missed">Missed</option>
            </select>
          </div>
          <button className="btn btn-primary" onClick={load}>Apply Filter</button>
        </div>
      </div>

      {/* Summary */}
      {data && (
        <div className="stats-grid" style={{ marginBottom: 20 }}>
          <div className="stat-card"><div><div className="stat-label">Total Scheduled</div><div className="stat-value">{summary.total}</div></div></div>
          <div className="stat-card"><div><div className="stat-label">Taken</div><div className="stat-value" style={{ color: "var(--success)" }}>{summary.taken}</div></div></div>
          <div className="stat-card"><div><div className="stat-label">Missed</div><div className="stat-value" style={{ color: "var(--danger)" }}>{summary.missed}</div></div></div>
          <div className="stat-card"><div><div className="stat-label">Adherence</div><div className="stat-value" style={{ color: "var(--primary)" }}>
            {summary.total > 0 ? `${Math.round((summary.taken / (summary.taken + summary.missed)) * 100)}%` : "—"}
          </div></div></div>
        </div>
      )}

      <div className="card">
        {loading ? <div className="empty-state">Loading history…</div> : results.length === 0 ? (
          <div className="empty-state"><History size={36} style={{ opacity: 0.3, marginBottom: 10 }} /><div>No history records found for this period.</div></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Medicine</th><th>Strength</th><th>Time</th><th>Dose</th><th>Status</th><th>Recorded At</th></tr></thead>
              <tbody>
                {results.map((d) => (
                  <tr key={d.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{d.scheduled_for}</td>
                    <td style={{ fontWeight: 600 }}>{d.medicine_name}</td>
                    <td>{d.strength}</td>
                    <td>{d.scheduled_time?.slice(0, 5)}</td>
                    <td>{d.units_per_dose}</td>
                    <td><StatusBadge status={d.status} /></td>
                    <td style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>
                      {d.recorded_at ? new Date(d.recorded_at).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PatientLayout>
  );
}
