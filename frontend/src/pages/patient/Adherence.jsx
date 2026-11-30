import { useCallback, useEffect, useState } from "react";
import PatientLayout from "../../layouts/PatientLayout";
import AdherenceDoughnut from "../../components/common/AdherenceDoughnut";
import { patientService } from "../../services/patientService";

function sevenDaysAgo() { const d = new Date(); d.setDate(d.getDate() - 6); return d.toISOString().split("T")[0]; }
const todayStr = () => new Date().toISOString().split("T")[0];

export default function PatientAdherence() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [params, setParams] = useState({ start_date: sevenDaysAgo(), end_date: todayStr(), group_by: "daily" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await patientService.getAdherence(params)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [params]);

  useEffect(() => { load(); }, [load]);

  const summary = data?.summary || {};
  const trends = data?.trends || [];

  return (
    <PatientLayout title="Adherence Report" subtitle="Track your medication compliance over time">
      {error && <div className="alert alert-error">{error}</div>}

      {/* Controls */}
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

      {loading ? <div className="empty-state">Loading report…</div> : (
        <div className="two-col-grid">
          <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, padding: 28 }}>
            <h2 className="card-title" style={{ alignSelf: "flex-start" }}>Overall Summary</h2>
            <AdherenceDoughnut
              taken={summary.doses_taken ?? 0}
              missed={summary.doses_missed ?? 0}
              pending={summary.doses_pending ?? 0}
              adherencePercentage={summary.adherence_percentage ?? 0}
            />
            <div style={{ width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {[
                ["Total Scheduled", summary.total_scheduled, "#334155"],
                ["Doses Taken", summary.doses_taken, "var(--success)"],
                ["Doses Missed", summary.doses_missed, "var(--danger)"],
                ["Doses Pending", summary.doses_pending, "var(--warning)"],
              ].map(([lbl, val, clr]) => (
                <div key={lbl} style={{ background: "#f8fafc", borderRadius: 8, padding: "10px 12px" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{lbl}</div>
                  <div style={{ fontSize: "1.3rem", fontWeight: 700, color: clr }}>{val ?? 0}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 16 }}>Trend Breakdown</h2>
            {trends.length === 0 ? <div className="empty-state">No data for this period.</div> : (
              <div className="table-wrap">
                <table>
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
                            <div style={{ flex: 1, background: "#e2e8f0", borderRadius: 999, height: 6, overflow: "hidden" }}>
                              <div style={{ width: `${t.adherence_percentage}%`, background: t.adherence_percentage >= 80 ? "var(--success)" : t.adherence_percentage >= 50 ? "var(--warning)" : "var(--danger)", height: "100%", borderRadius: 999 }} />
                            </div>
                            <span style={{ fontSize: "0.82rem", fontWeight: 600, minWidth: 36 }}>{t.adherence_percentage}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </PatientLayout>
  );
}
