import { useCallback, useEffect, useState } from "react";
import { Bell, ChevronLeft, ChevronRight } from "lucide-react";
import CaregiverLayout from "../../layouts/CaregiverLayout";
import StatusBadge from "../../components/common/StatusBadge";
import { caregiverService } from "../../services/caregiverService";

function formatDate(d) { return d.toISOString().split("T")[0]; }

export default function CaregiverSchedule() {
  const [date, setDate] = useState(new Date());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState({});
  const [patientFilter, setPatientFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = { date: formatDate(date) };
      if (patientFilter) params.patient_id = patientFilter;
      setData(await caregiverService.getSchedules(params));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [date, patientFilter]);

  useEffect(() => { load(); }, [load]);

  const handleReminder = async (dose) => {
    setSending((s) => ({ ...s, [dose.id]: true }));
    try {
      await caregiverService.sendReminder(dose.id);
      await load();
      alert("Reminder sent successfully!");
    } catch (e) { alert(e.message); }
    finally { setSending((s) => ({ ...s, [dose.id]: false })); }
  };

  const doses = data?.results || [];
  const navigate = (days) => setDate((d) => { const nd = new Date(d); nd.setDate(nd.getDate() + days); return nd; });

  const taken = doses.filter((d) => d.status === "taken").length;
  const missed = doses.filter((d) => d.status === "missed").length;
  const pending = doses.filter((d) => d.status === "pending").length;

  const patientIds = [...new Set(doses.map((d) => d.patient_id))];
  const patientNames = Object.fromEntries(doses.map((d) => [d.patient_id, d.patient_name]));

  return (
    <CaregiverLayout title="Medication Schedule" subtitle="Monitor all patients' doses for the selected date">
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate(-1)}><ChevronLeft size={16} /></button>
            <input type="date" value={formatDate(date)} onChange={(e) => setDate(new Date(e.target.value + "T00:00:00"))}
              style={{ border: "1px solid var(--border-color)", borderRadius: 8, padding: "6px 10px" }} />
            <button className="btn btn-secondary btn-sm" onClick={() => navigate(1)}><ChevronRight size={16} /></button>
            <button className="btn btn-secondary btn-sm" onClick={() => setDate(new Date())}>Today</button>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <select value={patientFilter} onChange={(e) => setPatientFilter(e.target.value)} style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid var(--border-color)" }}>
              <option value="">All Patients</option>
              {patientIds.map((id) => <option key={id} value={id}>{patientNames[id]}</option>)}
            </select>
            <div style={{ fontSize: "0.85rem" }}>
              <span style={{ color: "var(--success)", fontWeight: 600 }}>✓ {taken}</span> &nbsp;
              <span style={{ color: "var(--danger)", fontWeight: 600 }}>✕ {missed}</span> &nbsp;
              <span style={{ color: "var(--warning)", fontWeight: 600 }}>⏳ {pending}</span>
            </div>
          </div>
        </div>
      </div>

      {loading ? <div className="empty-state">Loading…</div> : doses.length === 0 ? (
        <div className="empty-state">No doses scheduled for this date.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {doses.map((d) => (
            <div key={d.id} className="card" style={{ padding: "14px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12,
              borderLeft: `4px solid ${d.status === "taken" ? "var(--success)" : d.status === "missed" ? "var(--danger)" : "var(--warning)"}` }}>
              <div>
                <div style={{ fontWeight: 700 }}>{d.patient_name}</div>
                <div style={{ fontSize: "0.9rem" }}>{d.medicine_name} <span style={{ color: "var(--text-muted)" }}>{d.strength}</span> · {d.scheduled_time?.slice(0, 5)} · {d.units_per_dose} tablet(s)</div>
                {d.instructions && <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{d.instructions}</div>}
                {d.last_reminder && <div style={{ fontSize: "0.75rem", color: "var(--primary)", marginTop: 4 }}>Reminder sent at {new Date(d.last_reminder.sent_at).toLocaleTimeString()}</div>}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <StatusBadge status={d.status} />
                {d.reminder_eligible && d.status === "pending" && (
                  <button className="btn btn-warning btn-sm" onClick={() => handleReminder(d)} disabled={sending[d.id]}>
                    <Bell size={13} /> {sending[d.id] ? "Sending…" : "Remind Patient"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </CaregiverLayout>
  );
}
