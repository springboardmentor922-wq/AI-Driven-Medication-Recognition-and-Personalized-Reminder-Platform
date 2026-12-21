import { useCallback, useEffect, useState } from "react";
import api from "../api";
import Icon from "../components/Icon";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/notifications");
      setNotifications(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch((requestError) =>
      setError(requestError.response?.data?.detail || "Notifications could not load."),
    );
  }, [load]);

  async function markRead(id) {
    try {
      await api.post(`/notifications/${id}/read`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Notification could not be updated.");
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">INBOX</p><h1>Notifications</h1><p className="intro">Medication reminders and stock alerts for your account.</p></div>
      </div>
      {error && <p className="error-message">{error}</p>}
      <div className="panel">
        {loading ? (
          <p className="loading-message">Loading notifications…</p>
        ) : notifications.length ? (
          <div className="notification-list">
            {notifications.map((item) => (
              <article className={`notification-card${item.read_at ? " notification-read" : ""}`} key={item.id}>
                <span className={`notification-icon notification-${item.category}`}>
                  <Icon
                    name={item.category === "low_stock" ? "capsule" : item.category === "missed_dose" ? "clock" : "bell"}
                    size={17}
                  />
                </span>
                <div className="notification-copy">
                  <div className="notification-title"><strong>{item.title}</strong><small>{new Date(item.created_at).toLocaleString()}</small></div>
                  <p>{item.message}</p>
                </div>
                {!item.read_at && <button className="text-button" onClick={() => markRead(item.id)}>Mark read</button>}
              </article>
            ))}
          </div>
        ) : <p className="empty-state">You’re all caught up.</p>}
      </div>
    </section>
  );
}
