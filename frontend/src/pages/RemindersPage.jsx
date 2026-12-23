import { useCallback, useEffect, useState } from "react";
import api from "../api";
import Icon from "../components/Icon";

export default function RemindersPage() {
  const [reminders, setReminders] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data }, { data: medicines }] = await Promise.all([
        api.get("/reminders/today"),
        api.get("/medicines"),
      ]);
      const names = new Map(medicines.map((item) => [item.id, item.name]));
      setReminders(data.map((item) => ({
        ...item,
        medicine_name: names.get(item.medicine_id),
      })));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch((requestError) =>
      setError(requestError.response?.data?.detail || "Reminders could not load."),
    );
  }, [load]);

  async function act(id, action, body) {
    setError("");
    try {
      await api.post(`/reminders/${id}/${action}`, body || {});
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Reminder could not be updated.");
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR DAILY PLAN</p>
          <h1>Reminders</h1>
          <p className="intro">A clear view of today's doses and what needs your attention.</p>
        </div>
        <div className="reminder-heading-date">
          <Icon name="calendar" size={17} />
          {new Date().toLocaleDateString(undefined, {
            month: "long",
            day: "numeric",
            year: "numeric",
          })}
        </div>
      </div>
      <div className="reminder-summary">
        {["pending", "taken", "missed", "snoozed"].map((status) => (
          <div className={`reminder-summary-item summary-${status}`} key={status}>
            <span>{status}</span>
            <strong>
              {reminders.filter((reminder) => reminder.status === status).length}
            </strong>
          </div>
        ))}
      </div>
      {error && <p className="error-message">{error}</p>}
      <div className="panel">
        {loading ? (
          <p className="loading-message">Loading today's reminders…</p>
        ) : reminders.length ? (
          <div className="reminder-list reminder-timeline">
            {reminders.map((reminder) => (
              <article className="reminder-card" key={reminder.id}>
                <div className="reminder-time-block">
                  <Icon name="clock" size={16} />
                  <span className="reminder-time">
                  {new Date(reminder.snoozed_until || reminder.scheduled_for).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  </span>
                </div>
                <div className="reminder-details">
                  <strong>{reminder.medicine_name || "Scheduled dose"}</strong>
                  <span>
                    {reminder.dose_quantity} units ·{" "}
                    {new Date(reminder.scheduled_for).toLocaleDateString()}
                  </span>
                </div>
                <span className={`status-pill status-${reminder.status}`}>{reminder.status}</span>
                {["pending", "snoozed"].includes(reminder.status) && (
                  <div className="reminder-actions">
                    <button className="button-primary small-button" onClick={() => act(reminder.id, "taken")}>Taken</button>
                    <button className="button-secondary small-button" onClick={() => act(reminder.id, "snooze", { minutes: 15 })}>Snooze 15m</button>
                    <button className="text-button danger-text" onClick={() => act(reminder.id, "missed")}>Missed</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state reminder-empty">
            <span className="empty-icon"><Icon name="calendar" size={22} /></span>
            <strong>No reminders scheduled today</strong>
            <span>Your active medication plan will appear here.</span>
          </div>
        )}
      </div>
      <p className="medical-disclaimer">
        Follow your clinician’s instructions. PillSync reminders do not replace medical advice.
      </p>
    </section>
  );
}
