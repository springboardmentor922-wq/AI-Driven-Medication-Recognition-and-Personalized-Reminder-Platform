import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import PatientLayout from "../../layouts/PatientLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { patientService } from "../../services/patientService";

function formatDate(d) {
  return d.toISOString().split("T")[0];
}

function displayDate(isoStr) {
  return new Date(isoStr + "T00:00:00").toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

export default function PatientSchedule() {
  const [date, setDate] = useState(new Date());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [marking, setMarking] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const d = await patientService.getDosesForDate(formatDate(date));
      setData(d);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [date]);

  useEffect(() => { load(); }, [load]);

  const handleMarkTaken = async (doseId) => {
    setMarking((m) => ({ ...m, [doseId]: true }));
    try {
      await patientService.markDoseTaken(doseId);
      setData((prev) => ({
        ...prev,
        results: prev.results.map((d) => d.id === doseId ? { ...d, status: "taken" } : d),
      }));
    } catch (e) { alert(e.message); }
    finally { setMarking((m) => ({ ...m, [doseId]: false })); }
  };

  const doses = data?.results || [];
  const taken = doses.filter((d) => d.status === "taken").length;
  const missed = doses.filter((d) => d.status === "missed").length;
  const pending = doses.filter((d) => d.status === "pending").length;

  const navigate = (days) => setDate((d) => { const nd = new Date(d); nd.setDate(nd.getDate() + days); return nd; });

  return (
    <PatientLayout title="Medication Schedule" subtitle={displayDate(formatDate(date))}>
      {error && <div className="alert alert-error">{error}</div>}

      {/* Date Navigator */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate(-1)}><ChevronLeft size={16} /></button>
            <input type="date" value={formatDate(date)} onChange={(e) => setDate(new Date(e.target.value + "T00:00:00"))}
              style={{ border: "1px solid var(--border-color)", borderRadius: 8, padding: "6px 10px" }} />
            <button className="btn btn-secondary btn-sm" onClick={() => navigate(1)}><ChevronRight size={16} /></button>
            <button className="btn btn-secondary btn-sm" onClick={() => setDate(new Date())}>Today</button>
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            {[["Taken", taken, "var(--success)"], ["Missed", missed, "var(--danger)"], ["Pending", pending, "var(--warning)"]].map(([l, v, c]) => (
              <span key={l} style={{ fontSize: "0.85rem", fontWeight: 600, color: c }}>{l}: {v}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Dose Cards */}
      {loading ? <div className="empty-state">Loading doses…</div> : doses.length === 0 ? (
        <div className="empty-state">
          <CalendarCheck size={36} style={{ opacity: 0.3, marginBottom: 10 }} />
          <div>No doses scheduled for this date.</div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {doses.map((d) => (
            <div key={d.id} className="card" style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14,
              borderLeft: `4px solid ${d.status === "taken" ? "var(--success)" : d.status === "missed" ? "var(--danger)" : "var(--warning)"}` }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: "1rem" }}>{d.medicine_name} <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>{d.strength}</span></div>
                <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginTop: 2 }}>
                  {d.scheduled_time?.slice(0, 5)} · {d.units_per_dose} {Number(d.units_per_dose) === 1 ? "tablet" : "tablets"}
                  {d.instructions && ` · ${d.instructions}`}
                </div>
                {d.last_reminder && (
                  <div style={{ fontSize: "0.75rem", color: "var(--primary)", marginTop: 4 }}>
                    Reminder sent by {d.last_reminder.caregiver_name} at {new Date(d.last_reminder.sent_at).toLocaleTimeString()}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <StatusBadge status={d.status} />
                {d.status === "pending" && (
                  <button className="btn btn-success btn-sm" onClick={() => handleMarkTaken(d.id)} disabled={marking[d.id]}>
                    <CheckCircle2 size={14} /> {marking[d.id] ? "Marking…" : "Mark Taken"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </PatientLayout>
  );
}
