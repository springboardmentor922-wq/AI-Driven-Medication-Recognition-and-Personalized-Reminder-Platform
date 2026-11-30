import { useCallback, useEffect, useState } from "react";
import CaregiverLayout from "../../layouts/CaregiverLayout";
import AdherenceDoughnut from "../../components/common/AdherenceDoughnut";
import { caregiverService } from "../../services/caregiverService";

function sevenDaysAgo() { const d = new Date(); d.setDate(d.getDate() - 6); return d.toISOString().split("T")[0]; }
const todayStr = () => new Date().toISOString().split("T")[0];

export default function CaregiverAdherence() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [params, setParams] = useState({ start_date: sevenDaysAgo(), end_date: todayStr(), group_by: "daily" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await caregiverService.getAdherence(params)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [params]);

  useEffect(() => { load(); }, [load]);

  const summary = data?.summary || {};
  const trends = data?.trends || [];
  const perPatient = data?.patient_breakdown || [];

  return (
    <CaregiverLayout title="Adherence Report" subtitle="Track medication compliance across all assigned patients">
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          {[["start_date", "From", "date"], ["end_date", "To", "date"]].map(([k, lbl, t]) => (
            <div key={k} className="form-group" style={{ marginBottom: 0 }}>
              <label>{lbl}</label>
              <input type={t} value={params[k]} onChange={(e) => setParams((p) => ({ ...p, [k]: e.target.value }))} />
            </div>
          ))}
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Group By</label>
            <select value={params.group_by} onChange={(e) => setParams((p) => ({ ...p, group_by: e.target.value }))}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          <button className="btn btn-primary" onClick={load}>Apply</button>
        </div>
      </div>

      {loading ? <div className="empty-state">Loading…</div> : (
        <>
          <div className="two-col-grid" style={{ marginBottom: 20 }}>
            <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, padding: 28 }}>
              <h2 className="card-title" style={{ alignSelf: "flex-start" }}>Combined Summary</h2>
              <AdherenceDoughnut taken={summary.doses_taken ?? 0} missed={summary.doses_missed ?? 0} pending={summary.doses_pending ?? 0} adherencePercentage={summary.adherence_percentage ?? 0} />
            </div>
            <div className="card">
              <h2 className="card-title" style={{ marginBottom: 14 }}>Per-Patient Breakdown</h2>
              {perPatient.length === 0 ? <div className="empty-state">No data.</div> : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {perPatient.map((p) => (
                    <div key={p.patient_id} style={{ background: "#f8fafc", borderRadius: 10, padding: "10px 14px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <span style={{ fontWeight: 700 }}>{p.patient_name}</span>
                        <span style={{ fontSize: "0.9rem", fontWeight: 700, color: p.adherence_percentage >= 80 ? "var(--success)" : p.adherence_percentage >= 50 ? "var(--warning)" : "var(--danger)" }}>{p.adherence_percentage}%</span>
                      </div>
                      <div style={{ background: "#e2e8f0", borderRadius: 999, height: 6 }}>
                        <div style={{ width: `${p.adherence_percentage}%`, background: p.adherence_percentage >= 80 ? "var(--success)" : p.adherence_percentage >= 50 ? "var(--warning)" : "var(--danger)", height: "100%", borderRadius: 999 }} />
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 4 }}>
                        {p.doses_taken} taken · {p.doses_missed} missed of {p.total_scheduled} scheduled
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 14 }}>{params.group_by.charAt(0).toUpperCase() + params.group_by.slice(1)} Trend</h2>
            {trends.length === 0 ? <div className="empty-state">No trend data.</div> : (
              <div className="table-wrap"><table>
                <thead><tr><th>Period</th><th>Scheduled</th><th>Taken</th><th>Missed</th><th>Adherence</th></tr></thead>
                <tbody>
                  {trends.map((t) => (
                    <tr key={t.period}>
                      <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{t.period}</td>
                      <td>{t.scheduled}</td>
                      <td style={{ color: "var(--success)", fontWeight: 600 }}>{t.taken}</td>
                      <td style={{ color: "var(--danger)", fontWeight: 600 }}>{t.missed}</td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ flex: 1, background: "#e2e8f0", borderRadius: 999, height: 6 }}>
                            <div style={{ width: `${t.adherence_percentage}%`, background: t.adherence_percentage >= 80 ? "var(--success)" : t.adherence_percentage >= 50 ? "var(--warning)" : "var(--danger)", height: "100%", borderRadius: 999 }} />
                          </div>
                          <span style={{ fontSize: "0.82rem", fontWeight: 600, minWidth: 36 }}>{t.adherence_percentage}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>
        </>
      )}
    </CaregiverLayout>
  );
}
