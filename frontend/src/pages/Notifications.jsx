
import { useEffect, useState } from "react";
import {
  Bell,
  CheckCheck,
  Clock,
  AlertCircle,
} from "lucide-react";
import api from "../services/api";
import "./Notifications.css";

function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadNotifications = async () => {
    try {
      const response = await api.get("/notifications/");
      const data = response.data;

      setNotifications(
        Array.isArray(data) ? data : data.items || []
      );
      setError("");
    } catch {
      setError("Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const markAsRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      await loadNotifications();
    } catch {
      setError("Unable to update notification.");
    }
  };

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length;

  return (
    <div className="notifications-page">
      <header className="notifications-header">
        <div>
          <h1>Notifications</h1>
          <p>Stay updated with your medication reminders.</p>
        </div>
        <Bell size={36} />
      </header>

      <div className="notification-summary">
        <div>
          <Bell size={23} />
          <span>Total Notifications</span>
          <strong>{notifications.length}</strong>
        </div>

        <div>
          <AlertCircle size={23} />
          <span>Unread Notifications</span>
          <strong>{unreadCount}</strong>
        </div>
      </div>

      <section className="notification-card">
        <h2>Recent Updates</h2>

        {error && <p className="notification-error">{error}</p>}

        {loading ? (
          <p>Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <p className="notification-empty">
            No notifications available.
          </p>
        ) : (
          notifications.map((item) => (
            <div
              className={
                item.is_read
                  ? "notification-item read"
                  : "notification-item unread"
              }
              key={item.id}
            >
              <div className="notification-icon">
                <Bell size={21} />
              </div>

              <div className="notification-details">
                <strong>{item.title || "Medication Reminder"}</strong>
                <p>{item.message || "You have a new notification."}</p>

                <span>
                  <Clock size={13} />
                  {item.created_at
                    ? new Date(item.created_at).toLocaleString()
                    : "Recently"}
                </span>
              </div>

              {!item.is_read && (
                <button
                  onClick={() => markAsRead(item.id)}
                  title="Mark as read"
                >
                  <CheckCheck size={18} />
                  Mark read
                </button>
              )}

              {item.is_read && (
                <span className="read-label">Read</span>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export default Notifications;
